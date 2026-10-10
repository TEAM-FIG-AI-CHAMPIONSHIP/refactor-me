"""게시본 근거 740건이 12개월 이내인지 확인한다 (#240/#241 완료 기준).

게시본 evidence에는 `publishedAt`이 전부 비어 있다(#241에서 확인). 날짜를
알려면 글 HTML을 다시 열어야 한다 — census의 `repair_dates.resolve_real_date`
(JSON-LD → og:published_time → time 태그 → __NEXT_DATA__)를 그대로
재사용한다. 같은 블로그를 두 규칙으로 읽지 않기 위해서다.

`check_dead_links.py`로 이미 403(medium.com·techblog.gccompany.co.kr)인
51건을 알고 있으므로, 그 51건만 requests 대신 Playwright로 받는다 —
나머지 689건에 매번 브라우저를 띄우면 느리고 불필요하다.

판정:
  pass    — 날짜를 찾았고 12개월 이내
  fail    — 날짜를 찾았는데 12개월 초과
  unknown — 날짜를 못 찾음(모든 방법 실패). 탈락이 아니라 "모름" —
            sitemap lastmod 는 신뢰 안 함(#58·#62)이라 기본값으로 못 채운다.

사용법:
  python pipeline/experiments/tech_blog_engineering_focus_29/scripts/check_freshness.py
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
OUTPUT_FILE = (
    PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29" / "freshness_check.json"
)

MAX_AGE_DAYS = 365
REQUEST_DELAY = 0.3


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


def classify(new_date: str | None, as_of: date) -> str:
    if not new_date:
        return "unknown"
    parsed = datetime.fromisoformat(new_date).date()
    return "pass" if (as_of - parsed).days <= MAX_AGE_DAYS else "fail"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=None)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    unique = collect_unique_evidence()
    blocked_ids = set()
    if DEAD_LINK_FILE.exists():
        dead_link_results = load_json(DEAD_LINK_FILE)
        blocked_ids = {aid for aid, r in dead_link_results.items() if r["status"] == "blocked"}

    article_ids = sorted(unique.keys())
    if args.limit:
        article_ids = article_ids[: args.limit]

    print(f"고유 글: {len(article_ids)}건 (403 차단으로 알려진 것 {len(blocked_ids & set(article_ids))}건은 브라우저로 받음)")

    as_of = datetime.now(UTC).date()
    session = requests.Session()
    session.headers.update(HEADERS)

    browser = None
    if not args.no_browser:
        from playwright.sync_api import sync_playwright

        playwright_ctx = sync_playwright().start()
        browser = playwright_ctx.chromium.launch()

    results = {}
    counts = {"pass": 0, "fail": 0, "unknown": 0}
    source_counts: dict[str, int] = {}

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

            status = classify(new_date, as_of)
            counts[status] += 1
            if source:
                source_counts[source] = source_counts.get(source, 0) + 1

            results[article_id] = {
                "url": url,
                "date": new_date,
                "source": source,
                "status": status,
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
    OUTPUT_FILE.write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    print()
    print("=" * 60)
    print("완료 —", OUTPUT_FILE)
    print(f"pass {counts['pass']} · fail {counts['fail']} · unknown {counts['unknown']}")
    print("날짜 출처 분포:", source_counts)

    if counts["fail"]:
        print()
        print(f"12개월 초과 {counts['fail']}건:")
        for article_id, r in results.items():
            if r["status"] == "fail":
                print(f"  {article_id}: {r['date']} — {r['url']}")


if __name__ == "__main__":
    main()
