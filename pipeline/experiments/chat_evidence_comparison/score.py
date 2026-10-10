"""범용 LLM 채팅(웹 검색)과 우리 게시본의 근거를 같은 규칙으로 채점한다 (#248).

비교 대상은 #240 에서 GPT 로 정했다가 claude.ai 채팅으로 바꿨다 — 우리 요약 · 제안도
Claude 로 만들어, 같은 모델이면 차이가 모델이 아니라 파이프라인 몫으로 남는다.

근거 1건마다 아래를 본다. 판단할 수 없으면 None 으로 두고 탈락으로 세지 않는다.

  exists     본문을 받을 수 있었는가 (우리: 본문 캐시, 채팅: requests → Playwright).
             없는 글에도 200 과 사이트 404 화면을 주는 블로그(카카오 등)가 있어, 블로그마다
             없는 주소를 한 번 열어 둔 화면과 거의 같은 본문은 받지 못한 것으로 본다
  same_blog  그 회사 기술 블로그의 글인가 (호스트가 같은가, medium.com 은 첫 경로까지)
  in_window  게시일이 게시본 window 안인가 — 날짜는 양쪽 다 글 HTML 에서 읽는다
             (repair_dates.resolve_real_date, A 의 수집기와 같은 규칙)
  title      적은 제목이 글 제목과 맞는가
  grounded   요약 ↔ 원문 — grounding.is_grounded() (우리: engineering_focus, 채팅: summary)
  quote      인용이 원문에 그대로 있는가 (보조). 게시본 제안의 quote 는 Git 에 없어 우리 쪽은 None

근거 1건의 판정은 B 의 형식(#246)처럼 셋으로 나눈다.
  confirmed — exists · same_blog · in_window · grounded 가 모두 True
  failed    — 하나라도 False
  unknown   — False 는 없고 None(판단 불가)이 있음

  python pipeline/experiments/chat_evidence_comparison/score.py

입력:
  data/published/<company>/<job>.json                       우리 근거
  data/work/tech_blog_engineering_focus_29/manual_content/  우리 원문 (fetch_article_content.py)
  data/work/chat_evidence_comparison/responses/<company>__<job>.json   채팅 답 (없으면 우리만 채점)
  --run run2 이면 responses/run2/ 를 읽고 scores_run2.* 로 쓴다 (재현성 확인)
출력:
  data/research/chat_evidence_comparison/scores.json · scores.md    집계와 근거별 판정 (본문 · 인용 원문 없음)
  data/work/chat_evidence_comparison/pages.json                     글 HTML 에서 읽은 날짜 · 제목 캐시
"""

import argparse
import html
import json
import re
import sys
from collections import Counter
from datetime import date
from itertools import combinations
from pathlib import Path
from urllib.parse import urlparse

import requests

PROJECT_ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
EXPERIMENTS = PROJECT_ROOT / "pipeline" / "experiments"
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))
sys.path.insert(0, str(EXPERIMENTS / "tech_blog_company_role_census" / "scripts"))
sys.path.insert(0, str(EXPERIMENTS / "tech_blog_engineering_focus_29" / "scripts"))

from collect import parse_date
from fetch_article_content import (
    HEADERS,
    fetch_via_playwright,
    fetch_via_requests,
    safe_filename,
)
from repair_dates import resolve_real_date

from career_compass_pipeline.grounding import GROUNDING_THRESHOLD, bigrams, is_grounded
from career_compass_pipeline.http_encoding import fix_response_encoding

PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
RESEARCH_FOCUS = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
SELECTED_PATH = (
    PROJECT_ROOT / "data" / "research" / "tech_blog_company_role_census" / "selected_companies.json"
)
CONTENT_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
WORK_DIR = PROJECT_ROOT / "data" / "work" / "chat_evidence_comparison"
RESPONSES_DIR = WORK_DIR / "responses"
PAGES_PATH = WORK_DIR / "pages.json"
OUT_DIR = PROJECT_ROOT / "data" / "research" / "chat_evidence_comparison"

TIMEOUT = 15
SHARED_HOSTS = {"medium.com"}  # 여러 회사가 같은 호스트를 쓰는 곳 — 첫 경로(publication)까지 본다
SIDES = ("ours", "chat")
CHECKS = ("exists", "same_blog", "in_window", "title", "grounded", "quote")
VERDICT_CHECKS = ("exists", "same_blog", "in_window", "grounded")
NOT_FOUND_PROBE = "__refactor_me_no_such_page__"
NOT_FOUND_SIMILARITY = 0.8  # 사이트 404 화면과 bigram Jaccard 가 이 이상이면 본문이 아니다
SAME_ARTICLE_SIMILARITY = 0.8  # 같은 제목을 내는 주소들의 본문 Jaccard 가 이 이상이면 같은 글
URL_DATE = re.compile(r"/(20\d{2})[-/]?(\d{2})[-/]?(\d{2})(?:[-/]|$)")  # /2025/09/21/ · /20250921-


class Browser:
    """Playwright 는 필요할 때 한 번만 띄운다. 못 띄우면 안내만 하고 브라우저 없이 계속한다."""

    def __init__(self):
        self._pw = self._browser = None
        self._unavailable = False

    def get(self):
        if self._browser is None and not self._unavailable:
            try:
                from playwright.sync_api import Error as PlaywrightError
                from playwright.sync_api import sync_playwright
            except ImportError:
                print("playwright 가 없어 브라우저 재시도 없이 채점합니다")
                self._unavailable = True
                return None
            try:
                self._pw = sync_playwright().start()
                self._browser = self._pw.chromium.launch(headless=True)
            except PlaywrightError as exc:
                print(f"브라우저를 띄우지 못해 브라우저 재시도 없이 채점합니다: {exc}")
                self._unavailable = True
        return self._browser

    def html(self, url: str) -> str | None:
        browser = self.get()
        if browser is None:
            return None
        from playwright.sync_api import Error as PlaywrightError

        context = browser.new_context(user_agent=HEADERS["User-Agent"], locale="ko-KR")
        try:
            page = context.new_page()
            page.goto(url, wait_until="networkidle", timeout=30000)
            return page.content()
        except PlaywrightError:
            return None
        finally:
            context.close()

    def close(self):
        if self._browser is not None:
            self._browser.close()
            self._pw.stop()


def normalize(text: str) -> str:
    return re.sub(r"[^가-힣a-z0-9]", "", (text or "").lower())


def host_and_head(url: str) -> tuple[str, str]:
    parsed = urlparse(url)
    host = parsed.netloc.lower().removeprefix("www.")
    head = parsed.path.strip("/").split("/")[0].lower()
    return host, head


def same_blog(url: str, blog_url: str) -> bool:
    host, head = host_and_head(url)
    blog_host, blog_head = host_and_head(blog_url)
    if host != blog_host:
        return False
    return host not in SHARED_HOSTS or head == blog_head


def html_title(page_html: str) -> str:
    for marker, end in (('property="og:title" content="', '"'), ("<title>", "<")):
        start = page_html.find(marker)
        if start >= 0:
            start += len(marker)
            return html.unescape(page_html[start : page_html.find(end, start)]).strip()
    return ""


def date_from_url(url: str) -> str | None:
    """HTML 에 게시일이 없을 때만 쓴다. 경로에 날짜가 들어 있는 블로그(/20250921-…)."""
    match = URL_DATE.search(urlparse(url).path)
    if not match:
        return None
    try:
        return date(*map(int, match.groups())).isoformat()
    except ValueError:
        return None


def read_page(url: str, session: requests.Session, browser: Browser, pages: dict) -> dict:
    """글 HTML 에서 게시일과 제목을 읽는다. requests 로 날짜를 못 찾으면 브라우저로 다시 연다."""
    if url in pages:
        return pages[url]
    html = None
    try:
        response = session.get(url, timeout=TIMEOUT)
        if response.ok:
            fix_response_encoding(response)
            html = response.text
    except requests.RequestException:
        pass
    value = resolve_real_date(html)[0] if html else None
    if not value:
        html = browser.html(url) or html
        value = resolve_real_date(html)[0] if html else None
    published = parse_date(value)
    pages[url] = {
        "published_at": published.date().isoformat() if published else date_from_url(url),
        "date_source": "html" if published else ("url" if date_from_url(url) else None),
        "title": html_title(html) if html else "",
    }
    return pages[url]


def title_matches(claimed: str, page_title: str) -> bool | None:
    claimed, page_title = normalize(claimed), normalize(page_title)
    if not claimed or not page_title:
        return None
    return claimed in page_title or page_title in claimed


def in_window(published_at: str | None, window: dict) -> bool | None:
    if not published_at:
        return None
    return (
        date.fromisoformat(window["from"])
        <= date.fromisoformat(published_at)
        <= date.fromisoformat(window["to"])
    )


def quote_in_content(quote: str | None, content: str | None) -> bool | None:
    if not quote or not content:
        return None
    squash = lambda s: re.sub(r"\s+", " ", s).strip().strip("\"'“”‘’")
    return squash(quote) in squash(content)


def fetch_content(url: str, session: requests.Session, browser: Browser) -> str | None:
    content, _ = fetch_via_requests(session, url)
    if not content and (pw := browser.get()) is not None:
        content, _ = fetch_via_playwright(pw, url)
    return content


def not_found_page(
    url: str, session: requests.Session, browser: Browser, cache: dict
) -> str | None:
    """이 블로그에서 일부러 없는 주소를 열었을 때 받는 본문 (블로그마다 한 번)."""
    parsed = urlparse(url)
    host, head = host_and_head(url)
    prefix = f"{head}/" if host in SHARED_HOSTS else ""
    key = f"__not_found__:{host}/{prefix}"
    if key not in cache:
        cache[key] = fetch_content(
            f"{parsed.scheme}://{parsed.netloc}/{prefix}{NOT_FOUND_PROBE}", session, browser
        )
    return cache[key]


def same_article_group(contents: list[str | None]) -> bool:
    """주소는 여럿이어도 본문이 모두 같은 글인가 (본문을 모르면 같다고 보지 않는다)."""
    if len(contents) < 2:
        return True
    grams = [bigrams(c) for c in contents if c]
    if len(grams) < len(contents):
        return False
    # 모든 쌍을 본다 — Jaccard 는 전이적이지 않아 이웃끼리만 보면 A~C 를 놓친다.
    # 본문이 구두점뿐이면 bigram 이 비므로, 비면 같은 글로 보지 않는다(is_not_found 와 같은 가드).
    return all(
        bool(a | b) and len(a & b) / len(a | b) >= SAME_ARTICLE_SIMILARITY
        for a, b in combinations(grams, 2)
    )


def is_not_found(content: str, not_found: str | None) -> bool:
    if not not_found:
        return False
    a, b = bigrams(content), bigrams(not_found)
    return bool(a | b) and len(a & b) / len(a | b) >= NOT_FOUND_SIMILARITY


def score_evidence(
    item: dict,
    content: str | None,
    page: dict,
    blog_url: str,
    window: dict,
    generic_titles: set[str],
) -> dict:
    grounded = None
    if content and item.get("summary"):
        grounded = is_grounded(item["summary"], content)
    checks = {
        "exists": bool(content),
        "same_blog": same_blog(item["url"], blog_url),
        "in_window": in_window(page["published_at"], window),
        # 블로그 모든 글이 같은 제목(사이트 이름)을 내면 글 제목을 확인할 수 없다
        "title": None
        if page["title"] in generic_titles
        else title_matches(item.get("title") or "", page["title"]),
        "grounded": grounded,
        "quote": quote_in_content(item.get("quote"), content),
    }
    verdict_values = [checks[k] for k in VERDICT_CHECKS]
    if False in verdict_values:
        verdict = "failed"
    elif None in verdict_values:
        verdict = "unknown"
    else:
        verdict = "confirmed"
    return {
        "url": item["url"],
        "title": item.get("title"),
        "claimed_published_at": item.get("published_at"),
        "page_published_at": page["published_at"],
        "date_source": page.get("date_source"),
        "summary": item.get("summary"),
        "checks": checks,
        "verdict": verdict,
    }


def load_ours(combo: dict, focus_by_id: dict, content_by_id: dict) -> list[tuple[dict, str | None]]:
    items = []
    for ev in combo["evidence"]:
        if ev["source"] != "blog":
            continue
        article_id = ev["id"].removeprefix("ev-")
        item = {
            "url": ev["url"],
            "title": ev["title"],
            "summary": focus_by_id.get(article_id),
            "quote": None,
        }
        items.append((item, content_by_id.get(article_id)))
    return items


def parse_response(text: str) -> dict:
    """채팅 답에서 JSON 을 꺼낸다. 코드 블록이나 앞뒤 설명이 섞여 있어도 첫 { 부터 마지막 } 까지 읽는다."""
    return json.loads(text[text.find("{") : text.rfind("}") + 1])


def load_chat(
    path: Path, session: requests.Session, browser: Browser, cache: dict
) -> list[tuple[dict, str | None]]:
    response = parse_response(path.read_text())
    items, seen = [], set()
    for area in response.get("areas") or []:
        for ev in area.get("evidence") or []:
            url = (ev.get("url") or "").strip()
            if not url or url in seen:
                continue
            seen.add(url)
            if url not in cache:
                cache[url] = fetch_content(url, session, browser)
            items.append(({**ev, "url": url}, cache[url]))
    return items


def summarize(scored: list[dict]) -> dict:
    verdicts = Counter(s["verdict"] for s in scored)
    summary = {
        "evidence": len(scored),
        **{v: verdicts[v] for v in ("confirmed", "failed", "unknown")},
    }
    for key in CHECKS:
        values = [s["checks"][key] for s in scored]
        summary[key] = {
            "true": sum(v is True for v in values),
            "false": sum(v is False for v in values),
            "unknown": sum(v is None for v in values),
        }
    return summary


def render_md(result: dict) -> str:
    lines = [
        f"# 채팅 vs 우리 — 근거 정확도 비교 (#248, {result['run']})",
        "",
        f"채팅: {result['comparator']}",
        "",
        f"요약 ↔ 원문 기준치 {result['grounding_threshold']}. 확인 = 본문 있음 · 같은 블로그 · 기간 안 · 요약 근거 있음이 모두 참,",
        "탈락 = 하나라도 거짓, 모름 = 거짓은 없고 판단 불가가 있음. 모름은 탈락으로 세지 않는다.",
        "",
        "| 조합 | 쪽 | 근거 | 확인 | 탈락 | 모름 | 본문 있음 | 같은 블로그 | 기간 안 (모름) | 제목 일치 (모름) | 요약 근거 (모름) | 인용 그대로 (모름) |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for combo in result["combos"]:
        for side in SIDES:
            s = combo.get(side)
            if s is None:
                lines.append(f"| `{combo['combo']}` | {side} | — | | | | | | | | | |")
                continue
            s = s["summary"]

            def cell(k: str, s: dict = s) -> str:
                return f"{s[k]['true']} ({s[k]['unknown']})"

            lines.append(
                f"| `{combo['combo']}` | {side} | {s['evidence']} | {s['confirmed']} | {s['failed']} | {s['unknown']} | {s['exists']['true']} | "
                f"{s['same_blog']['true']} | {cell('in_window')} | {cell('title')} | {cell('grounded')} | {cell('quote')} |"
            )
    lines += ["", "## 합계", ""]
    for side in SIDES:
        t = result["totals"].get(side)
        if t:
            lines.append(
                f"- **{side}**: 근거 {t['evidence']} · 확인 {t['confirmed']} · 탈락 {t['failed']} · 모름 {t['unknown']}"
            )
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description="채팅과 우리 근거를 같은 규칙으로 채점한다")
    parser.add_argument("--run", default="run1", help="run1(기본) 또는 run2 처럼 재실행 이름")
    args = parser.parse_args()
    responses_dir = RESPONSES_DIR if args.run == "run1" else RESPONSES_DIR / args.run
    suffix = "" if args.run == "run1" else f"_{args.run}"
    meta_path = RESPONSES_DIR / "_meta.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}

    samples = json.loads((HERE / "samples.json").read_text())["samples"]
    blog_urls = {
        c["name"]: c["blog_url"] for c in json.loads(SELECTED_PATH.read_text())["companies"]
    }
    # 통합 파일에 없는 회사(우아한형제들 등)는 회사별 파일에만 있다
    focus_by_id = {}
    for path in [
        RESEARCH_FOCUS / "engineering_focus_all.json",
        *sorted((RESEARCH_FOCUS / "engineering_focus").glob("*.json")),
    ]:
        for r in json.loads(path.read_text()):
            if r.get("engineering_focus"):
                focus_by_id.setdefault(r["article_id"], r["engineering_focus"])
    pages = json.loads(PAGES_PATH.read_text()) if PAGES_PATH.exists() else {}
    content_cache_path = WORK_DIR / "chat_content.json"
    content_cache = (
        json.loads(content_cache_path.read_text()) if content_cache_path.exists() else {}
    )

    session = requests.Session()
    session.headers.update(HEADERS)
    browser = Browser()
    result = {
        "run": args.run,
        "comparator": f"{meta.get('comparator', '')} · {meta.get('model', '')}",
        "grounding_threshold": GROUNDING_THRESHOLD,
        "combos": [],
        "totals": {},
    }
    all_scored = {side: [] for side in SIDES}

    try:
        for sample in samples:
            key = f"{sample['company']}__{sample['job']}"
            combo = json.loads(
                (PUBLISHED_DIR / sample["company"] / f"{sample['job']}.json").read_text()
            )
            company_name = combo["company"]["name"]
            cache_path = CONTENT_DIR / f"{safe_filename(company_name)}.json"
            content_by_id = (
                {r["article_id"]: r["content"] for r in json.loads(cache_path.read_text())}
                if cache_path.exists()
                else {}
            )
            sides = {"ours": load_ours(combo, focus_by_id, content_by_id)}
            response_path = responses_dir / f"{key}.json"
            if response_path.exists():
                sides["chat"] = load_chat(response_path, session, browser, content_cache)

            entry = {"combo": f"{sample['company']}/{sample['job']}", "tier": sample["tier"]}
            for side, items in sides.items():
                for item, _ in items:
                    read_page(item["url"], session, browser, pages)
                # 사이트 404 화면을 본문으로 받은 것은 양쪽 다 본문 없음으로 돌린다
                sides[side] = [
                    (
                        item,
                        None
                        if content
                        and is_not_found(
                            content, not_found_page(item["url"], session, browser, content_cache)
                        )
                        else content,
                    )
                    for item, content in items
                ]
            # 서로 다른 글 둘 이상이 같은 페이지 제목을 내면 사이트 공통 제목으로 본다.
            # 같은 글을 두 주소로 적은 경우(채널톡)는 본문이 같으니 공통 제목이 아니다
            content_by_url = {i["url"]: c for its in sides.values() for i, c in its}
            urls_by_title: dict[str, list[str]] = {}
            for url in content_by_url:
                urls_by_title.setdefault(pages[url]["title"], []).append(url)
            generic_titles = {
                title
                for title, urls in urls_by_title.items()
                if title and not same_article_group([content_by_url[u] for u in urls])
            }
            for side, items in sides.items():
                scored = [
                    score_evidence(
                        item,
                        content,
                        pages[item["url"]],
                        blog_urls[company_name],
                        combo["window"],
                        generic_titles,
                    )
                    for item, content in items
                ]
                entry[side] = {"summary": summarize(scored), "evidence": scored}
                all_scored[side] += scored
                s = entry[side]["summary"]
                print(
                    f"{entry['combo']:28s} {side:4s} 근거 {len(scored):3d} · 확인 {s['confirmed']:3d} · 탈락 {s['failed']:2d} · 모름 {s['unknown']:2d}"
                )
            result["combos"].append(entry)
    finally:
        browser.close()
        WORK_DIR.mkdir(parents=True, exist_ok=True)
        PAGES_PATH.write_text(json.dumps(pages, ensure_ascii=False, indent=2) + "\n")
        content_cache_path.write_text(json.dumps(content_cache, ensure_ascii=False) + "\n")

    result["totals"] = {side: summarize(scored) for side, scored in all_scored.items() if scored}
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / f"scores{suffix}.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    )
    (OUT_DIR / f"scores{suffix}.md").write_text(render_md(result))
    print(f"\n{(OUT_DIR / f'scores{suffix}.md').relative_to(PROJECT_ROOT)}")


if __name__ == "__main__":
    main()
