"""회사 목록의 기술블로그에서 지난 수집 이후의 새 글만 모은다 (#240 A, #242).

    python pipeline/experiments/incremental_collect/scripts/run_incremental.py

흐름

    ① config/companies.json 에서 회사 읽기 (회사 하나가 한 줄 — 새 회사도 한 줄 추가로 끝)
    ② RSS 로 글 목록 받기                    census collect.py 의 collect_rss 재사용
    ③ RSS 가 없거나 기준일까지 못 닿으면 sitemap   census collect_round2.py 의 함수 재사용
    ④ 이미 본 글 / 새 글 / 확인 필요로 나누기
    ⑤ 새 글만 본문 추출
    ⑥ data/work 에 레코드, data/research 에 요약

"이미 본 글" 은 Git 에 있는 영역 근거(group*_areas.json, 1,044건)와 본 글 장부
(seen_articles.json, #274 ⑧)를 합친 것이다. article_id 가 census 수집기와 같은 방식
(URL sha256 앞 16자)이라 ID 로 바로 대조된다. 장부는 이 스크립트가 쓰지 않고, 갱신 루프
끝에서 update_seen.py 가 쓴다 — 개발용 실행이 장부를 건드리지 않게.
기준선에 글이 하나도 없는 회사(새로 추가한 회사)는 최근 12개월 전부를 새 글로 본다.

날짜를 모르는 글은 버리지 않고 "확인 필요" 로 남긴다(#78). sitemap 의 lastmod 는
수집일로 찍히는 등 믿을 수 없어(#58, #62) 글 HTML 의 게시일로 다시 확인하고,
HTML 에도 없으면 확인 필요로 둔다.
"""

from __future__ import annotations

import argparse
import glob
import hashlib
import json
import os
import signal
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urljoin, urlparse

import requests
from dateutil.relativedelta import relativedelta

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EXPERIMENT = PROJECT_ROOT / "pipeline" / "experiments" / "incremental_collect"
CENSUS_SCRIPTS = PROJECT_ROOT / "pipeline" / "experiments" / "tech_blog_company_role_census" / "scripts"
FOCUS_SCRIPTS = PROJECT_ROOT / "pipeline" / "experiments" / "tech_blog_engineering_focus_29" / "scripts"
COMPANIES_FILE = EXPERIMENT / "config" / "companies.json"
BASELINE_GLOB = str(PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "group*_areas.json")
WORK_DIR = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "runs"
RESEARCH_DIR = PROJECT_ROOT / "data" / "research" / "incremental_collect" / "runs"
# HTML 에서 확인한 게시일. sitemap lastmod 가 매번 바뀌는 곳(삼성반도체)도 다음 실행부터 다시 열지 않는다.
DATE_CACHE = PROJECT_ROOT / "data" / "work" / "incremental_collect" / "date_cache.json"
# 본 글 장부(#274 ⑧). 원문이 없어 커밋한다 — 다른 컴퓨터 · Actions 에서도 같은 장부를 읽는다.
SEEN_FILE = PROJECT_ROOT / "data" / "research" / "incremental_collect" / "seen_articles.json"

# 수집 · 날짜 · sitemap 규칙은 census 수집기 것을 그대로 쓴다. 여기서 다시 만들면
# 같은 블로그를 두 규칙으로 읽게 된다.
sys.path.insert(0, str(CENSUS_SCRIPTS))
from collect import HEADERS, article_id, collect_rss, parse_date  # noqa: E402
from collect_round2 import parse_sitemap, robots_sitemaps, under_blog  # noqa: E402
from repair_dates import resolve_real_date  # noqa: E402  (#62: JSON-LD → og → time → __NEXT_DATA__)
from url_filters import looks_like_article  # noqa: E402

from career_compass_pipeline.collected_article_validation import validate_collected_article  # noqa: E402
from career_compass_pipeline.http_encoding import fix_response_encoding  # noqa: E402  (collect_round2 가 경로를 잡는다)
from career_compass_pipeline.near_duplicates import find_near_duplicates  # noqa: E402
from career_compass_pipeline.seen_ledger import (  # noqa: E402
    default_since,
    empty_ledger,
    retry_ids,
    seen_ids as ledger_seen_ids,
)

# 브라우저 재시도는 본문 캐시 수집기(fetch_article_content.py)와 같은 함수를 쓴다.
sys.path.insert(0, str(FOCUS_SCRIPTS))
from fetch_article_content import extract_article_text, fetch_via_playwright  # noqa: E402

# 첫 수집(#30 census)이 9/13 이라 하루 앞으로 잡는다. 겹치는 글은 ID 로 걸러지므로
# 넉넉하게 잡아도 "이미 본 글" 로 빠질 뿐이다.
DEFAULT_SINCE = "2026-09-12"
NEW_COMPANY_MONTHS = 12
TIMEOUT = 12
# requests 의 timeout 은 "응답이 멈춘 시간" 이라, 서버가 본문을 조금씩 흘려보내면 끝없이 기다린다
# (2026-10-10 GS리테일 한 요청 585초). 본문을 받는 요청은 전체 시간도 이 안으로 자른다.
TOTAL_TIMEOUT = 30
DELAY = 0.3  # #39: 빠르게 순회하면 Cloudflare 가 IP 단위로 일시 차단한 전례가 있다
MAX_DATE_CHECKS = 500  # 회사당 HTML 로 게시일을 새로 확인할 최대 글 수 (캐시에 있으면 세지 않는다)
MIN_CONTENT = 300


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    """임시 파일에 다 쓴 뒤 바꿔치기한다 — 중간에 끊겨도 반쯤 쓴 파일이 남지 않는다(#249 리뷰)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    tmp.replace(path)


def get_with_deadline(session: requests.Session, url: str) -> requests.Response:
    """전체 시간이 TOTAL_TIMEOUT 을 넘으면 requests.Timeout 을 낸다.

    덩어리 단위로 읽으며 시간을 재면, 서버가 몇 바이트씩 흘려보낼 때 덩어리가 찰 때까지
    확인할 틈이 없다. 그래서 요청 전체에 알람(SIGALRM)을 건다. 수집은 메인 스레드에서만
    돌아 쓸 수 있고, 알람이 없는 OS(Windows)에서는 그냥 요청한다.
    """
    if not hasattr(signal, "SIGALRM"):
        return session.get(url, timeout=TIMEOUT)

    def on_alarm(signum, frame):
        raise requests.Timeout(f"{TOTAL_TIMEOUT}초 안에 응답을 다 받지 못함: {url}")

    previous = signal.signal(signal.SIGALRM, on_alarm)
    signal.setitimer(signal.ITIMER_REAL, TOTAL_TIMEOUT)
    try:
        return session.get(url, timeout=TIMEOUT)
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        signal.signal(signal.SIGALRM, previous)


def site_key(url: str) -> tuple[str, str]:
    """(호스트, 첫 경로). medium.com/daangn 과 medium.com/miridih 처럼 호스트를 나눠 쓰는 블로그를 가른다."""
    parsed = urlparse(url)
    first = next((part for part in parsed.path.split("/") if part), "")
    return parsed.netloc.lower(), first.lower()


def load_baseline() -> tuple[set[str], set[str], set[tuple[str, str]]]:
    """이미 본 article_id 전체 · 기준선 회사 이름 · 기준선 글의 site_key.

    "이미 본 글" 은 회사와 상관없이 1,044건 전체로 대조한다 — config 에서 회사 표기만
    바꿔도 기존 글이 새 글로 되살아나지 않게(#243 리뷰).
    """
    ids: set[str] = set()
    names: set[str] = set()
    sites: set[tuple[str, str]] = set()
    for path in sorted(glob.glob(BASELINE_GLOB)):
        doc = load_json(Path(path))
        companies = doc if isinstance(doc, list) else doc.get("companies", [doc])
        for company in companies:
            names.add(company["company"])
            for area in company.get("areas") or []:
                for ev in area.get("evidence") or []:
                    if ev.get("article_id"):
                        ids.add(ev["article_id"])
                    if ev.get("url"):
                        sites.add(site_key(ev["url"]))
    return ids, names, sites


def blocked_status(session: requests.Session, url: str) -> int | None:
    """블로그 홈이 요청을 막으면(403 · 429) 그 코드를, 아니면 None 을 돌려준다.

    RSS 도 sitemap 도 못 찾았을 때 "주소가 틀렸다" 와 "사이트가 막았다" 를 가른다.
    우아한형제들 블로그는 Cloudflare 가 403 을 준다. 2026-10-10 에는 같은 시각 다른
    컴퓨터에서 200 이라 IP 에 따른 차단으로 봤다(#39 와 같은 현상). 2026-11-27 에는 같은
    컴퓨터에서 requests 는 403, 브라우저는 200 이었다 — 요청 방식으로도 막는다(#357).
    """
    try:
        response = session.get(url, timeout=TIMEOUT, stream=True)
        response.close()
    except requests.RequestException:
        return None
    finally:
        time.sleep(DELAY)
    return response.status_code if response.status_code in (403, 429) else None


def resolve_blog_url(session: requests.Session, url: str) -> str:
    """블로그 주소가 리다이렉트되면 최종 주소를 쓴다 (래블업: /category/engineering → /engineering, 308).

    sitemap 글을 "이 블로그 아래인가" 로 거를 때 원래 주소를 쓰면 전부 걸러진다.

    최종 주소만 필요하니 본문은 받지 않는다(stream). requests 의 timeout 은 전체 시간이
    아니라 "응답이 멈춘 시간" 이라, 서버가 본문을 조금씩 흘려보내면 몇 분씩 붙잡힌다
    (2026-10-10 GS리테일에서 585초).
    """
    try:
        response = session.get(url, timeout=TIMEOUT, allow_redirects=True, stream=True)
        response.close()
    except requests.RequestException:
        return url
    finally:
        time.sleep(DELAY)
    final = response.url if response.ok else url
    if unquote(final) == unquote(url):
        return url  # 한글 경로가 퍼센트 인코딩으로 돌아온 것뿐 (컴투스 /tag/기술이야기/)
    return final if urlparse(final).netloc == urlparse(url).netloc else url


def discover_by_sitemap(session: requests.Session, source: dict, since: datetime) -> dict[str, dict]:
    """sitemap 에서 기준일 이후(또는 lastmod 없는) 글 후보를 찾는다. 게시일은 아직 미확정."""
    blog_url = source["url"]
    if "medium.com" in urlparse(blog_url).netloc:
        return {}  # Medium 전역 sitemap 은 블로그 밖 URL 만 준다 (census 와 같은 판단)
    roots = robots_sitemaps(session, blog_url) + [
        urljoin(blog_url, "/sitemap.xml"),
        urljoin(blog_url, "/wp-sitemap.xml"),
        urljoin(blog_url, "/sitemap_index.xml"),
    ]
    raw: dict[str, str | None] = {}
    visited: set[str] = set()
    for root in dict.fromkeys(roots):
        parse_sitemap(session, root, since, visited, raw, [0])
    return {
        url: {"url": url, "title": "", "published_at": None, "lastmod": lastmod, "discovered_by": ["sitemap"]}
        for url, lastmod in raw.items()
        if under_blog(url, blog_url) and looks_like_article(url, blog_url)
    }


def fetch_published(session: requests.Session, url: str) -> tuple[datetime | None, str, str | None]:
    """글 HTML 에서 게시일과 제목을 읽는다. 날짜 규칙은 repair_dates 의 것을 그대로 쓴다."""
    try:
        response = get_with_deadline(session, url)
    except requests.RequestException:
        return None, "", None
    finally:
        time.sleep(DELAY)
    if not response.ok:
        return None, "", None
    fix_response_encoding(response)
    html = response.text
    value, source = resolve_real_date(html)
    title = ""
    for marker in ('property="og:title" content="', "<title>"):
        start = html.find(marker)
        if start >= 0:
            start += len(marker)
            title = html[start : html.find('"' if marker.endswith('"') else "<", start)].strip()
            break
    return parse_date(value), title, source


def extract_content(session: requests.Session, url: str) -> dict:
    """본문을 받아 추출한다. 403 은 blocked 로 따로 센다 (당근 · 여기어때)."""
    try:
        response = get_with_deadline(session, url)
    except requests.RequestException as exc:
        return {"http_status": None, "extraction": "failed", "error": type(exc).__name__}
    finally:
        time.sleep(DELAY)
    if not response.ok:
        if response.status_code in (404, 410):
            state = "gone"  # 죽은 링크 — B 검증에서 fail · http_404 (#246)
        elif response.status_code in (403, 429):
            state = "blocked"
        else:
            state = "failed"
        return {"http_status": response.status_code, "extraction": state}
    fix_response_encoding(response)  # #146: charset 없는 사이트의 한글 깨짐
    # 추출 규칙(네이버 D2 Next.js 데이터 · 컴투스 관련글, #357)은 게시본 원문 수집기와 같은
    # 함수를 쓴다(#359). 같은 블로그를 두 규칙으로 읽지 않게
    content, content_source = extract_article_text(response.text)
    if not content:
        return {"http_status": response.status_code, "extraction": "failed"}
    result = {
        "http_status": response.status_code,
        "extraction": "ok" if len(content) >= MIN_CONTENT else "short",
        "content": content,
        "content_length": len(content),
        "content_hash": hashlib.sha256(content.encode("utf-8")).hexdigest(),
    }
    if content_source:
        result["content_source"] = content_source
    return result


class _BrowserResponse:
    """collect_rss 가 응답에서 쓰는 것(ok · status_code · content)만 갖춘다."""

    def __init__(self, status: int, content: bytes) -> None:
        self.status_code = status
        self.ok = 200 <= status < 400
        self.content = content


class BrowserGetter:
    """collect_rss 에 requests 세션 대신 넘겨 RSS 를 브라우저로 받는다(#357).

    우아한형제들은 requests 에 403 을 주고 브라우저에는 200 을 준다. RSS 해석 규칙은
    census 의 collect_rss 를 그대로 쓰려고, 세션의 get 모양만 흉내 낸다.
    """

    def __init__(self, browser) -> None:
        self.browser = browser

    def get(self, url: str, timeout=None, **_kwargs) -> _BrowserResponse:
        context = self.browser.new_context(user_agent=HEADERS["User-Agent"], locale="ko-KR")
        try:
            response = context.new_page().goto(url, wait_until="load", timeout=TOTAL_TIMEOUT * 1000)
            if response is None:
                raise requests.RequestException(f"브라우저 응답 없음: {url}")
            return _BrowserResponse(response.status, response.body())
        except requests.RequestException:
            raise
        except Exception as exc:  # noqa: BLE001 — collect_rss 는 RequestException 만 건너뛴다
            raise requests.RequestException(f"{type(exc).__name__}: {url}") from exc
        finally:
            context.close()
            time.sleep(DELAY)


class LazyBrowser:
    """requests 로 본문을 못 받았을 때만 브라우저를 띄운다.

    네이버(D2) · 카카오 · NHN Cloud 는 JS 로 그려져 본문이 비고, 당근 · 여기어때는
    requests 에 403 을 준다. 둘 다 브라우저로는 열린다(#240 댓글, 20/20).
    playwright 가 설치돼 있지 않으면 재시도 없이 넘어간다.
    """

    def __init__(self, enabled: bool) -> None:
        self.enabled = enabled
        self._playwright = None
        self._browser = None

    def get(self):
        if not self.enabled:
            return None
        if self._browser is None:
            try:
                from playwright.sync_api import sync_playwright
            except ImportError:
                print("playwright 가 없어 브라우저 재시도를 건너뜁니다 (pip install playwright)", flush=True)
                self.enabled = False
                return None
            try:
                self._playwright = sync_playwright().start()
                self._browser = self._playwright.chromium.launch()
            except Exception as exc:  # noqa: BLE001 — 브라우저 미설치 등. 재시도만 끄고 수집은 계속한다
                print(f"브라우저를 띄우지 못해 재시도를 건너뜁니다 ({type(exc).__name__}) — "
                      "python -m playwright install chromium", flush=True)
                if self._playwright is not None:
                    self._playwright.stop()
                    self._playwright = None
                self.enabled = False
                return None
        return self._browser

    def close(self) -> None:
        if self._browser is not None:
            self._browser.close()
        if self._playwright is not None:
            self._playwright.stop()


def load_widget_references(exclude_run: str) -> dict[str, list[str]]:
    """이전 실행에서 위젯(not_article)으로 판정된 본문을 회사별로 모은다.

    한 실행에서 한 번만 나온 위젯은 짝이 없어 못 잡는다. 이전 실행의 위젯과도 대조하면
    잡힌다(#243 B 리뷰 제안). 실행 결과는 data/work 에만 있으니 로컬에 있는 만큼만 쓴다.
    """
    references: dict[str, list[str]] = {}
    for path in sorted(WORK_DIR.glob("*/articles.json")):
        if path.parent.name == exclude_run:
            continue
        try:
            records = load_json(path)
        except (json.JSONDecodeError, OSError, UnicodeDecodeError):
            # 끊긴 실행이 남긴 파일 — 참조가 조금 줄어들 뿐이니 건너뛴다. 이걸로 수집 전체가
            # 멈추면 안 된다(#249 리뷰)
            print(f"이전 실행 결과를 읽지 못해 건너뜁니다: {path}", flush=True)
            continue
        for record in records if isinstance(records, list) else []:
            if record.get("extraction") == "not_article" and record.get("content") and record.get("company"):
                references.setdefault(record["company"], []).append(record["content"])
    return references


def mark_near_duplicates(records: list[dict], references: list[str]) -> int:
    """같은 회사 안에서 본문이 거의 같은 글을 본문이 아닌 것(not_article)으로 바꾼다.

    판정은 ``career_compass_pipeline.near_duplicates`` 가 한다(단어 집합 Jaccard 0.6).
    """
    fetched = {r["article_id"]: r for r in records if r.get("extraction") == "ok" and r.get("content")}
    flagged = find_near_duplicates({aid: r["content"] for aid, r in fetched.items()}, references=references)
    for aid in flagged:
        fetched[aid]["extraction"] = "not_article"
    return len(flagged)


def collect_company(
    session: requests.Session,
    source: dict,
    seen_ids: set[str],
    since: datetime,
    retry: set[str],
    date_cache: dict,
    browser: LazyBrowser,
    widget_references: list[str],
    as_of: datetime,
    args,
) -> tuple[list[dict], dict]:
    name = source["name"]
    report: dict = {"company": name, "blog_url": source["url"], "since": since.date().isoformat()}
    resolved = resolve_blog_url(session, source["url"])
    if resolved != source["url"]:
        report["blog_url_resolved"] = resolved
        source = {**source, "url": resolved}

    # ② RSS
    found, rss = collect_rss(session, source, since)
    time.sleep(DELAY)
    blocked = None
    if not rss.get("rss_url"):
        # 블로그가 requests 를 막으면(우아한형제들) RSS 를 브라우저로 한 번 더 받는다(#357)
        blocked = blocked_status(session, source["url"])
        if blocked and (pw := browser.get()) is not None:
            found, rss = collect_rss(BrowserGetter(pw), source, since)
            report["rss_by_browser"] = bool(rss.get("rss_url"))
            report["blocked_status"] = blocked
    report["rss"] = {k: rss[k] for k in ("rss_url", "entry_count", "oldest")}
    oldest = parse_date(rss.get("oldest"))
    rss_reaches = bool(rss.get("rss_url") and oldest and oldest <= since)
    strategy = ["rss"] if rss.get("rss_url") else []

    # ③ RSS 가 없거나 기준일까지 못 닿으면 sitemap 으로 보충
    if not rss_reaches:
        extra = discover_by_sitemap(session, source, since)
        for url, item in extra.items():
            found.setdefault(url, item)
        if extra:
            strategy.append("sitemap")
        report["sitemap_candidates"] = len(extra)
    report["strategy"] = "+".join(strategy) or "none"
    if report["strategy"] == "none":
        report["blocked_status"] = blocked if blocked is not None else blocked_status(session, source["url"])
    report["rss_reaches_since"] = rss_reaches

    # ④ 나누기 — 날짜를 모르는 새 후보는 HTML 게시일로 한 번 확인한다
    records, counts = [], {"seen": 0, "new": 0, "needs_review": 0, "older": 0}
    date_checks = 0
    for url, item in found.items():
        aid = article_id(url)
        if aid in seen_ids:
            counts["seen"] += 1
            continue
        published = parse_date(item.get("published_at"))
        date_source = "rss" if published else None
        title = item.get("title") or ""
        if not published and url in date_cache:
            cached = date_cache[url]
            published, date_source = parse_date(cached["published_at"]), f"html:{cached['source']}"
            title = title or cached.get("title", "")
        elif not published and date_checks < MAX_DATE_CHECKS:
            html_date, html_title, html_source = fetch_published(session, url)
            date_checks += 1
            if html_date:
                published, date_source = html_date, f"html:{html_source}"
                date_cache[url] = {"published_at": html_date.isoformat(), "source": html_source, "title": html_title}
            title = title or html_title
        # 지난번에 본문을 못 받은 글은 기준일이 당겨져도 다시 시도한다(seen_ledger)
        if published and published < since and aid not in retry:
            counts["older"] += 1
            continue
        status = "new" if published else "needs_review"
        counts[status] += 1
        records.append(
            {
                "article_id": aid,
                "company": name,
                "blog_url": source["url"],
                "url": url,
                "title": title,
                "published_at": published.isoformat() if published else None,
                "date_source": date_source,
                "sitemap_lastmod": item.get("lastmod"),
                "discovered_by": item.get("discovered_by", []),
                "status": status,
            }
        )
    report["date_checks"] = date_checks

    # ⑤ 새 글만 본문 추출 — requests 가 실패하면 브라우저로 한 번 더
    extraction = {
        "ok": 0, "short": 0, "blocked": 0, "gone": 0, "failed": 0, "not_article": 0,
        "by_browser": 0, "by_next_data": 0, "without_related": 0,
    }
    fetched_at = datetime.now(timezone.utc).isoformat()
    for record in records:
        if record["status"] != "new" or args.no_content:
            continue
        result = extract_content(session, record["url"])
        result["fetched_by"] = "requests"
        if result.get("content_source") == "next_data" and result["extraction"] == "ok":
            extraction["by_next_data"] += 1
        if result.get("content_source") == "without_related" and result["extraction"] == "ok":
            extraction["without_related"] += 1
        # 죽은 링크(gone)는 브라우저로 다시 열어도 살아나지 않는다. 다시 받으면 사이트의 404 화면이
        # 본문으로 들어가 ok 로 덮인다 — 카카오 · 버즈빌에서 재현(#249 리뷰)
        if result["extraction"] not in ("ok", "gone") and (pw := browser.get()) is not None:
            content, _ = fetch_via_playwright(pw, record["url"])
            if content:
                result.update(
                    extraction="ok",
                    fetched_by="playwright",
                    content=content,
                    content_length=len(content),
                    content_hash=hashlib.sha256(content.encode("utf-8")).hexdigest(),
                )
                extraction["by_browser"] += 1
        record.update(result, fetched_at=fetched_at)
        extraction[result["extraction"]] += 1
    not_article = mark_near_duplicates(records, widget_references)
    extraction["ok"] -= not_article
    extraction["not_article"] += not_article

    # ⑥ B 의 검증 — 레코드마다 {status, reasons} 를 붙인다 (#240 안건 3, #246).
    # 이 단계 레코드에는 요약(engineering_focus)이 없어 요약 ↔ 원문 대조는 들어가지 않는다.
    validation: dict = {"pass": 0, "fail": 0, "unknown": 0, "reasons": {}}
    for record in records:
        result = validate_collected_article(record, as_of=as_of)
        record["validation"] = result
        validation[result["status"]] += 1
        for code in result["reasons"]:
            validation["reasons"][code] = validation["reasons"].get(code, 0) + 1

    report.update(counts=counts, extraction=extraction, validation=validation)
    return records, report


def render_summary(meta: dict, reports: list[dict]) -> str:
    total = {"seen": 0, "new": 0, "needs_review": 0, "older": 0}
    blocked = ok = not_article = 0
    checked = {"pass": 0, "fail": 0, "unknown": 0}
    reason_totals: dict[str, int] = {}
    for r in reports:
        v = r.get("validation", {})
        for key in checked:
            checked[key] += v.get(key, 0)
        for code, n in v.get("reasons", {}).items():
            reason_totals[code] = reason_totals.get(code, 0) + n
        for key in total:
            total[key] += r.get("counts", {}).get(key, 0)
        blocked += r.get("extraction", {}).get("blocked", 0)
        ok += r.get("extraction", {}).get("ok", 0)
        not_article += r.get("extraction", {}).get("not_article", 0)
    lines = [
        f"# 증분 수집 실행 — {meta['run_id']}",
        "",
        f"기준일 {meta['since']}"
        + (f" (새 회사 {sum(1 for r in reports if r.get('new_company'))}곳은 최근 {NEW_COMPANY_MONTHS}개월)"
           if any(r.get("new_company") for r in reports) else "")
        + f" · 실행 {meta['as_of']} · 회사 {len(reports)}곳"
        + (" · 본문 추출 생략" if meta["no_content"] else ""),
        *(["", f"> {meta['note']}"] if meta.get("note") else []),
        "",
        f"**새 글 {total['new']}건 · 확인 필요 {total['needs_review']}건 · 이미 본 글 {total['seen']}건**"
        f" (기준일 이전으로 판명 {total['older']}건)",
        "",
        f"새 글 본문: 확보 {ok}건 · 본문 아님 {not_article}건 · 403 {blocked}건",
        "",
        f"검증(새 글 + 확인 필요): **통과 {checked['pass']} · 실패 {checked['fail']} · 모름 {checked['unknown']}**"
        + (" — " + " · ".join(f"`{k}` {v}" for k, v in sorted(reason_totals.items(), key=lambda t: -t[1]))
           if reason_totals else ""),
        "",
        "| 회사 | 방식 | 새 글 | 확인 필요 | 이미 본 글 | 본문 ok/짧음/403/404/실패/본문아님 | 검증 통과/실패/모름 | 비고 |",
        "|---|---|---:|---:|---:|---|---|---|",
    ]
    for r in reports:
        c, e, v = r.get("counts", {}), r.get("extraction", {}), r.get("validation", {})
        note = []
        if r.get("error"):
            note.append(f"오류: {r['error']}")
        if r.get("new_company"):
            note.append("새 회사 — 최근 12개월 전부")
        if r.get("strategy") == "none" and r.get("blocked_status"):
            note.append(f"블로그가 요청을 막음({r['blocked_status']}) — 잠시 뒤 `--only` 로 다시 실행")
        elif r.get("strategy") == "none":
            note.append("RSS · sitemap 모두 못 찾음 — URL 확인")
        elif not r.get("rss_reaches_since") and "sitemap" not in r.get("strategy", ""):
            note.append("RSS 가 기준일까지 못 닿음")
        if r.get("blog_url_resolved"):
            note.append(f"주소 리다이렉트 → {r['blog_url_resolved']}")
        if r.get("rss_by_browser"):
            note.append(f"RSS 를 브라우저로 받음(requests 는 {r.get('blocked_status') or '차단'})")
        if e.get("by_browser"):
            note.append(f"브라우저로 {e['by_browser']}건 받음")
        if e.get("by_next_data"):
            note.append(f"Next.js 데이터에서 본문 {e['by_next_data']}건 받음")
        if e.get("without_related"):
            note.append(f"관련글 영역을 빼고 본문 {e['without_related']}건 다시 뽑음")
        if e.get("blocked"):
            note.append("본문 403")
        if e.get("gone"):
            note.append(f"죽은 링크 {e['gone']}건")
        if e.get("not_article"):
            note.append(f"본문 아님 {e['not_article']}건 — 같은 회사 글끼리 거의 같은 내용(위젯)")
        if c.get("new") and (e.get("short", 0) + e.get("failed", 0)) == c["new"]:
            note.append("본문 비어 있음 — JS 렌더 의심")
        lines.append(
            f"| {r['company']} | {r.get('strategy', '-')} | {c.get('new', 0)} | {c.get('needs_review', 0)} "
            f"| {c.get('seen', 0)} | {e.get('ok', 0)}/{e.get('short', 0)}/{e.get('blocked', 0)}/{e.get('gone', 0)}"
            f"/{e.get('failed', 0)}/{e.get('not_article', 0)} "
            f"| {v.get('pass', 0)}/{v.get('fail', 0)}/{v.get('unknown', 0)} | {' · '.join(note)} |"
        )
    return "\n".join(lines) + "\n"


def step_counts(reports: list[dict]) -> dict:
    """회사별 리포트의 건수를 합친다 — 판정(새 글 · 확인 필요 · 이미 본 글 · 오래됨)과 검증 결과."""
    totals: dict[str, int] = {}
    for r in reports:
        for key, value in r.get("counts", {}).items():
            totals[key] = totals.get(key, 0) + value
        for key in ("pass", "fail", "unknown"):
            totals[f"validation_{key}"] = totals.get(f"validation_{key}", 0) + r.get("validation", {}).get(key, 0)
    return totals


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--since",
        help=f"기존 회사의 새 글 기준일 (기본: 장부의 그 회사 마지막 수집일 - 7일, 장부에 없으면 {DEFAULT_SINCE})",
    )
    parser.add_argument("--only", action="append", help="이 회사만 (여러 번 지정 가능)")
    parser.add_argument("--no-content", action="store_true", help="본문 추출을 건너뛴다 (목록만 빠르게)")
    parser.add_argument("--no-browser", action="store_true", help="requests 로 실패한 본문을 브라우저로 다시 받지 않는다")
    parser.add_argument("--run-id", help="결과 디렉터리 이름 (기본: 실행 시각)")
    args = parser.parse_args()

    as_of = datetime.now(timezone.utc)
    ledger = load_json(SEEN_FILE) if SEEN_FILE.exists() else empty_ledger()
    run_id = args.run_id or as_of.strftime("%Y%m%d-%H%M")
    sources = load_json(COMPANIES_FILE)
    if args.only:
        sources = [s for s in sources if s["name"] in args.only]
    seen_ids, baseline_names, baseline_sites = load_baseline()
    seen_ids |= ledger_seen_ids(ledger)
    retry = retry_ids(ledger)
    print(f"이미 본 글 {len(seen_ids)}건 · 다시 시도 {len(retry)}건", flush=True)
    date_cache = load_json(DATE_CACHE) if DATE_CACHE.exists() else {}
    widget_references = load_widget_references(exclude_run=run_id)

    session = requests.Session()
    session.headers.update(HEADERS)
    browser = LazyBrowser(enabled=not args.no_browser and not args.no_content)
    records, reports = [], []
    for source in sources:
        new_company = source["name"] not in baseline_names and site_key(source["url"]) not in baseline_sites
        # 기준일은 회사마다 따로 — 장부의 마지막 수집 시각이 회사별이다(seen_ledger)
        if args.since:
            since_text, since_source = args.since, "argument"
        else:
            since_text, since_source = default_since(ledger, source["name"], DEFAULT_SINCE)
        since = datetime.fromisoformat(since_text).replace(tzinfo=timezone.utc)
        company_since = as_of - relativedelta(months=NEW_COMPANY_MONTHS) if new_company else since
        try:
            found, report = collect_company(
                session, source, seen_ids, company_since, retry, date_cache, browser,
                widget_references.get(source["name"], []), as_of, args,
            )
        except Exception as exc:  # noqa: BLE001 — 한 회사 실패가 전체를 멈추면 안 된다
            found, report = [], {"company": source["name"], "blog_url": source["url"], "error": str(exc)[:200]}
        report["new_company"] = new_company
        report["since_source"] = since_source
        c = report.get("counts", {})
        print(
            f"{source['name']:24} {report.get('strategy', 'error'):12} 새 글 {c.get('new', 0):3} · "
            f"확인 필요 {c.get('needs_review', 0):3} · 이미 본 글 {c.get('seen', 0):3}",
            flush=True,
        )
        records.extend(found)
        reports.append(report)
        save_json(DATE_CACHE, date_cache)
    browser.close()

    company_sinces = {r["since"] for r in reports if r.get("since") and not r.get("new_company")}
    sources_used = {r["since_source"] for r in reports if not r.get("new_company")}
    meta = {
        "run_id": run_id,
        "as_of": as_of.isoformat(timespec="seconds"),
        "since": (
            next(iter(company_sinces)) if len(company_sinces) == 1
            else f"회사별 {min(company_sinces)} ~ {max(company_sinces)}" if company_sinces
            else args.since or DEFAULT_SINCE
        ),
        "since_source": next(iter(sources_used)) if len(sources_used) == 1 else "mixed",
        "no_content": args.no_content,
        "companies": len(sources),
    }
    save_json(WORK_DIR / run_id / "articles.json", records)  # 원문 포함 — Git 제외
    save_json(WORK_DIR / run_id / "report.json", {**meta, "companies": reports})
    summary = render_summary(meta, reports)
    RESEARCH_DIR.mkdir(parents=True, exist_ok=True)
    (RESEARCH_DIR / f"{run_id}.md").write_text(summary, encoding="utf-8")
    save_json(RESEARCH_DIR / f"{run_id}.json", {**meta, "companies": reports})  # 원문 없음
    if report_path := os.environ.get("REFRESH_STEP_REPORT"):  # 갱신 루프(#274)가 단계 기록으로 모은다
        save_json(Path(report_path), {"counts": step_counts(reports)})
    print()
    print(summary)


if __name__ == "__main__":
    main()
