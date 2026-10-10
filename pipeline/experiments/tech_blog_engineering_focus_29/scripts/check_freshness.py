"""게시본 근거 740건이 12개월 이내인지 확인한다 (#240/#241 완료 기준).

게시본 evidence에는 `publishedAt`이 전부 비어 있다(#241에서 확인). 날짜를
알려면 글 HTML을 다시 열어야 한다 — census의 `repair_dates.resolve_real_date`
(JSON-LD → og:published_time → time 태그 → __NEXT_DATA__)를 그대로
재사용한다. 같은 블로그를 두 규칙으로 읽지 않기 위해서다.

`check_dead_links.py`로 이미 403(medium.com·techblog.gccompany.co.kr)인
51건을 알고 있으므로, 그 51건만 requests 대신 Playwright로 받는다 —
나머지 689건에 매번 브라우저를 띄우면 느리고 불필요하다.

HTML에서 못 찾으면 census 1차 수집(`data/work/tech_blog_company_role_census/
collected/articles.json`)의 **RSS 출처** `published_at`으로 보완한다 —
sitemap `lastmod`는 신뢰 안 하기로 했으므로(#58·#62) `discovered_by`에
`rss`가 있을 때만 쓴다(meteorqz6 리뷰, PR #261).

두 가지를 같이 본다:
  - **오늘(`--as-of`) 기준 12개월** — "지금도 신선한가". 실행 시점이
    늦어질수록 fail이 늘어난다(A의 증분 수집으로 갱신하는 이유).
  - **게시본 window(2025-09-18~2026-09-18) 기준** — "수집 규칙이
    지켜졌나". 날짜가 바뀌지 않으므로 고정값이다.

판정(두 기준 각각):
  pass    — 날짜를 찾았고 기준 안
  fail    — 날짜를 찾았는데 기준 밖
  unknown — 날짜를 못 찾음(모든 방법 실패). 탈락이 아니라 "모름".

대표 비율은 #240/C(#251)의 집계 규칙대로 **측정 가능한 것(pass+fail)
중 pass 비율**로 낸다 — unknown은 분모에는 넣되 통과/탈락 비율에서는
뺀다.

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py --as-of 2026-10-11  # 최종 실행은 날짜를 고정
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py --limit 20  # 시험
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py --no-browser  # 403 51건은 unknown으로 둠
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import UTC, date, datetime
from pathlib import Path

import requests

SCRIPTS_DIR = Path(__file__).resolve().parent
CENSUS_SCRIPTS = SCRIPTS_DIR.parents[2] / "experiments" / "tech_blog_company_role_census" / "scripts"
sys.path.insert(0, str(CENSUS_SCRIPTS))

from repair_dates import HEADERS, fetch_html, resolve_real_date

PROJECT_ROOT = Path(__file__).resolve().parents[4]
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
DEAD_LINK_FILE = (
    PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "dead_link_check.json"
)
CENSUS_COLLECTED_FILE = (
    PROJECT_ROOT / "data" / "work" / "tech_blog_company_role_census" / "collected" / "articles.json"
)
OUTPUT_FILE = (
    PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "freshness_check.json"
)

MAX_AGE_DAYS = 365
REQUEST_DELAY = 0.3
WINDOW_FROM = date(2025, 9, 18)
WINDOW_TO = date(2026, 9, 18)


def load_json(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def collect_unique_evidence() -> dict[str, dict]:
    unique: dict[str, dict] = {}
    for combo_path in sorted(PUBLISHED_DIR.glob("*/*.json")):
        if combo_path.name == "index.json":
            continue
        published = load_json(combo_path)
        for ev in published["evidence"]:
            if ev.get("source") != "blog":
                continue
            article_id = ev["id"].removeprefix("ev-")
            unique.setdefault(article_id, {"url": ev["url"], "title": ev.get("title", "")})
    return unique


def load_rss_dates() -> dict[str, str]:
    """census 1차 수집의 RSS 출처 published_at만 ``article_id → 날짜``로 돌려준다.

    sitemap만으로 찾은 글은 제외한다(#58·#62: lastmod 미신뢰).
    """
    if not CENSUS_COLLECTED_FILE.exists():
        return {}
    dates = {}
    for article in load_json(CENSUS_COLLECTED_FILE):
        if "rss" in article.get("discovered_by", []) and article.get("published_at"):
            dates[article["article_id"]] = article["published_at"][:10]
    return dates


def fetch_html_via_playwright(browser, url: str) -> tuple[str | None, str | None]:
    context = browser.new_context(user_agent=HEADERS["User-Agent"], locale="ko-KR")
    page = context.new_page()
    try:
        try:
            page.goto(url, wait_until="networkidle", timeout=30000)
        except Exception:  # noqa: BLE001, S110 — networkidle 타임아웃이어도 html은 읽어본다
            pass
        page.wait_for_timeout(1500)
        html = page.content()
    except Exception as exc:  # noqa: BLE001
        context.close()
        return None, str(exc)[:100]
    context.close()
    return html, None


def classify(new_date: str | None, bound_from: date, bound_to: date | None = None) -> str:
    if not new_date:
        return "unknown"
    parsed = datetime.fromisoformat(new_date).date()
    if bound_to is not None:
        return "pass" if bound_from <= parsed <= bound_to else "fail"
    return "pass" if (bound_from - parsed).days <= MAX_AGE_DAYS else "fail"


def launch_browser():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("playwright가 없어 403 51건은 unknown으로 둡니다 (pip install playwright)")
        return None, None
    try:
        ctx = sync_playwright().start()
        return ctx, ctx.chromium.launch()
    except Exception as exc:  # noqa: BLE001
        print(f"브라우저를 띄우지 못해 403 51건은 unknown으로 둡니다 ({type(exc).__name__})")
        return None, None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument(
        "--as-of",
        type=str,
        default=None,
        help="ISO 날짜(YYYY-MM-DD). 안 주면 실행 시각의 오늘. B·A·C가 같은 날짜를 쓰려면 최종 실행 때 고정한다(#78 원칙)",
    )
    args = parser.parse_args()

    as_of = date.fromisoformat(args.as_of) if args.as_of else datetime.now(UTC).date()

    unique = collect_unique_evidence()
    blocked_ids = set()
    if DEAD_LINK_FILE.exists():
        dead_link_results = load_json(DEAD_LINK_FILE)
        blocked_ids = {aid for aid, r in dead_link_results.items() if r["status"] == "blocked"}

    rss_dates = load_rss_dates()

    article_ids = sorted(unique.keys())
    if args.limit:
        article_ids = article_ids[: args.limit]

    print(
        f"고유 글: {len(article_ids)}건 (403 차단으로 알려진 것 "
        f"{len(blocked_ids & set(article_ids))}건은 브라우저로 받음, as_of={as_of})"
    )

    session = requests.Session()
    session.headers.update(HEADERS)

    browser, playwright_ctx = (None, None)
    if not args.no_browser:
        playwright_ctx, browser = launch_browser()

    results = {}
    counts = {"pass": 0, "fail": 0, "unknown": 0}
    window_counts = {"pass": 0, "fail": 0, "unknown": 0}
    source_counts: dict[str, int] = {}
    rss_backfilled = 0

    try:
        for i, article_id in enumerate(article_ids, start=1):
            entry = unique[article_id]
            url = entry["url"]

            if article_id in blocked_ids and browser is not None:
                html, error = fetch_html_via_playwright(browser, url)
            else:
                html, error = fetch_html(session, url)
                time.sleep(REQUEST_DELAY)

            if error or not html:
                new_date, source = None, None
            else:
                new_date, source = resolve_real_date(html)

            if not new_date and article_id in rss_dates:
                new_date, source = rss_dates[article_id], "rss_backfill"
                rss_backfilled += 1

            status = classify(new_date, as_of)
            window_status = classify(new_date, WINDOW_FROM, WINDOW_TO)
            counts[status] += 1
            window_counts[window_status] += 1
            if source:
                source_counts[source] = source_counts.get(source, 0) + 1

            results[article_id] = {
                "url": url,
                "date": new_date,
                "source": source,
                "status": status,
                "window_status": window_status,
                "error": error,
            }

            if i % 50 == 0 or i == len(article_ids):
                print(
                    f"  {i}/{len(article_ids)} — pass {counts['pass']} · "
                    f"fail {counts['fail']} · unknown {counts['unknown']}"
                )
    finally:
        if browser is not None:
            browser.close()
            playwright_ctx.stop()

    OUTPUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_FILE.write_text(
        json.dumps({"as_of": as_of.isoformat(), "results": results}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    def rate(c: dict) -> float:
        measurable = c["pass"] + c["fail"]
        return c["pass"] / measurable * 100 if measurable else 0.0

    print()
    print("=" * 60)
    print("완료 —", OUTPUT_FILE)
    print(f"[오늘({as_of}) 기준 12개월] pass {counts['pass']} · fail {counts['fail']} · unknown {counts['unknown']}")
    print(f"  측정 가능한 것 중 통과율: {rate(counts):.1f}% ({counts['pass']}/{counts['pass']+counts['fail']})")
    print(
        f"[게시본 window({WINDOW_FROM}~{WINDOW_TO}) 기준] pass {window_counts['pass']} · "
        f"fail {window_counts['fail']} · unknown {window_counts['unknown']}"
    )
    print(f"  측정 가능한 것 중 통과율: {rate(window_counts):.1f}% ({window_counts['pass']}/{window_counts['pass']+window_counts['fail']})")
    print("날짜 출처 분포:", source_counts, f"(RSS 보완 {rss_backfilled}건 포함)")

    if counts["fail"]:
        print()
        print(f"[오늘 기준] 12개월 초과 {counts['fail']}건:")
        for article_id, r in results.items():
            if r["status"] == "fail":
                print(f"  {article_id}: {r['date']} — {r['url']}")

    if window_counts["fail"]:
        print()
        print(f"[window 기준] window 밖 {window_counts['fail']}건:")
        for article_id, r in results.items():
            if r["window_status"] == "fail":
                print(f"  {article_id}: {r['date']} — {r['url']}")


if __name__ == "__main__":
    main()
