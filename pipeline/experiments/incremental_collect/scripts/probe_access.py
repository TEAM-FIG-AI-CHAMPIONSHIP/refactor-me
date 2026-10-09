"""선정 33곳 기술블로그에 실제로 닿는지 확인한다 (#240 1단계).

수집은 하지 않는다. 회사마다 홈 · RSS · robots/sitemap · 글 1편에 요청을 보내
응답 코드와 차단 신호만 기록한다. 같은 스크립트를 로컬과 GitHub Actions 러너에서
각각 돌려 비교하면, 러너 IP 에서만 막히는 곳이 드러난다.

사용법 (저장소 루트에서):

    python pipeline/experiments/incremental_collect/scripts/probe_access.py --label local
    python pipeline/experiments/incremental_collect/scripts/probe_access.py --label actions --out probe-actions.json
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse

import feedparser
import requests

PROJECT_ROOT = Path(__file__).resolve().parents[4]
CENSUS_SCRIPTS = PROJECT_ROOT / "pipeline" / "experiments" / "tech_blog_company_role_census" / "scripts"
SELECTED_FILE = PROJECT_ROOT / "data" / "research" / "tech_blog_company_role_census" / "selected_companies.json"
CENSUS_CONFIG = PROJECT_ROOT / "pipeline" / "experiments" / "tech_blog_company_role_census" / "config" / "companies.json"

# RSS 후보 주소 규칙은 census 수집기와 같은 것을 쓴다. 여기서 따로 만들면
# "프로브는 됐는데 수집은 안 된다" 가 생긴다.
sys.path.insert(0, str(CENSUS_SCRIPTS))
from collect import HEADERS, rss_candidates  # noqa: E402

TIMEOUT = 12
DELAY = 0.5  # #39: 빠르게 순회하면 Cloudflare 가 IP 단위로 일시 차단한 전례가 있다

CHALLENGE_MARKERS = (
    "just a moment",
    "cf-chl",
    "challenge-platform",
    "attention required",
    "enable javascript and cookies",
)


def load_sources() -> list[dict]:
    """선정 33곳에 census 설정의 rss_url 을 붙인다."""
    config = {c["name"]: c for c in json.loads(CENSUS_CONFIG.read_text(encoding="utf-8"))}
    selected = json.loads(SELECTED_FILE.read_text(encoding="utf-8"))
    selected = selected if isinstance(selected, list) else selected["companies"]
    sources = []
    for item in selected:
        base = config.get(item["name"], {})
        sources.append({"name": item["name"], "url": item["blog_url"], "rss_url": base.get("rss_url")})
    return sources


def fetch(session: requests.Session, url: str) -> dict:
    """요청 하나의 결과를 차단 신호와 함께 돌려준다. 예외는 삼킨다."""
    started = time.monotonic()
    try:
        response = session.get(url, timeout=TIMEOUT, allow_redirects=True)
    except requests.RequestException as exc:
        return {"url": url, "status": None, "error": type(exc).__name__}
    finally:
        time.sleep(DELAY)
    head = response.content[:20000].decode("utf-8", errors="ignore").lower()
    return {
        "url": url,
        "status": response.status_code,
        "server": response.headers.get("server"),
        "cloudflare": "cf-ray" in response.headers,
        "challenge": response.headers.get("cf-mitigated") == "challenge"
        or any(marker in head for marker in CHALLENGE_MARKERS),
        "bytes": len(response.content),
        "elapsed_ms": int((time.monotonic() - started) * 1000),
        "_response": response,
    }


def strip(result: dict) -> dict:
    return {k: v for k, v in result.items() if not k.startswith("_")}


def same_host_links(html: str, blog_url: str) -> int:
    """홈 HTML 안에서 같은 호스트의 하위 경로 링크 수. 너무 적으면 JS 렌더를 의심한다."""
    host = urlparse(blog_url).netloc
    count = 0
    for href in re.findall(r'href=["\']([^"\'#]+)', html):
        parsed = urlparse(urljoin(blog_url, href))
        if parsed.netloc == host and parsed.path.strip("/"):
            count += 1
    return count


def probe_company(session: requests.Session, source: dict) -> dict:
    home = fetch(session, source["url"])
    links = None
    if home.get("status") == 200:
        links = same_host_links(home["_response"].text, source["url"])

    feed = {"url": None, "status": None, "entries": 0}
    first_link = None
    tried = []
    for candidate in rss_candidates(source):
        result = fetch(session, candidate)
        tried.append(strip(result))
        if result.get("status") != 200:
            continue
        parsed = feedparser.parse(result["_response"].content)
        if parsed.entries:
            feed = {"url": candidate, "status": 200, "entries": len(parsed.entries)}
            first_link = parsed.entries[0].get("link")
            break
    if not feed["url"] and tried:
        # 피드를 못 찾았으면 가장 그럴듯한 실패 코드를 남긴다 (403 > 그 밖)
        statuses = [t.get("status") for t in tried]
        feed["status"] = 403 if 403 in statuses else statuses[0]

    robots = fetch(session, urljoin(source["url"], "/robots.txt"))
    sitemap_url = None
    if robots.get("status") == 200:
        for line in robots["_response"].text.splitlines():
            if line.lower().startswith("sitemap:"):
                sitemap_url = line.split(":", 1)[1].strip()
                break
    sitemap = fetch(session, sitemap_url or urljoin(source["url"], "/sitemap.xml"))

    article = strip(fetch(session, first_link)) if first_link else None

    # 수집에 꼭 필요한 홈 · 피드 · 글 본문만 차단 판정에 넣는다.
    # robots/sitemap 만 막힌 곳은 RSS 로 모을 수 있으므로 표에만 남긴다.
    blocked = any(
        r and (r.get("status") in (403, 429) or r.get("challenge"))
        for r in (home, article)
    ) or feed["status"] in (403, 429)
    if blocked:
        verdict = "blocked"
    elif feed["url"] and article and article.get("status") == 200:
        verdict = "ok"
    elif feed["url"]:
        verdict = "feed_only"
    elif home.get("status") == 200 and links is not None and links < 3:
        verdict = "js_render_suspect"
    elif sitemap.get("status") == 200:
        verdict = "sitemap_only"
    else:
        verdict = "unreachable"

    return {
        "company": source["name"],
        "blog_url": source["url"],
        "verdict": verdict,
        "home": strip(home),
        "home_links": links,
        "feed": feed,
        "robots": strip(robots),
        "sitemap": strip(sitemap),
        "article": article,
    }


def render_markdown(label: str, rows: list[dict]) -> str:
    counts: dict[str, int] = {}
    for row in rows:
        counts[row["verdict"]] = counts.get(row["verdict"], 0) + 1
    lines = [
        f"## 접근 확인 — {label}",
        "",
        " · ".join(f"{k} {v}" for k, v in sorted(counts.items())),
        "",
        "| 회사 | 판정 | 홈 | RSS | 글 1편 | sitemap | Cloudflare |",
        "|---|---|---:|---|---:|---:|:---:|",
    ]
    for row in rows:
        feed = row["feed"]
        feed_cell = f"{feed['status']} ({feed['entries']}건)" if feed["url"] else f"{feed['status']} (없음)"
        article = row["article"]["status"] if row["article"] else "—"
        lines.append(
            f"| {row['company']} | {row['verdict']} | {row['home'].get('status')} | {feed_cell} "
            f"| {article} | {row['sitemap'].get('status')} | {'O' if row['home'].get('cloudflare') else ''} |"
        )
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--label", default="local", help="결과에 붙일 실행 환경 이름 (local / actions)")
    parser.add_argument("--out", type=Path, help="결과 JSON 경로")
    parser.add_argument("--only", action="append", help="이 회사만 (여러 번 지정 가능)")
    args = parser.parse_args()

    sources = load_sources()
    if args.only:
        sources = [s for s in sources if s["name"] in args.only]

    session = requests.Session()
    session.headers.update(HEADERS)
    rows = []
    for source in sources:
        row = probe_company(session, source)
        print(f"{row['verdict']:18} {source['name']}", flush=True)
        rows.append(row)

    result = {
        "label": args.label,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "companies": rows,
    }
    markdown = render_markdown(args.label, rows)
    print()
    print(markdown)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write(markdown)


if __name__ == "__main__":
    main()
