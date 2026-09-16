"""generate_project_proposals.py(3단계: 프로젝트 방향 제안 생성)가 근거로
쓸 게시글 본문 전체를 로컬에 캐시한다.

확정된 Area evidence(article_id/title/url)는 이미 여러 회사에 걸쳐
git에 커밋돼 있지만, 본문 전체는 원칙상 커밋하지 않는다
(pipeline/experiments/tech_blog_areas/README.md 참고). 그래서 제안
생성 LLM 호출 직전에, evidence에 있는 article_id/url 그대로(재수집
아님 — article_id를 새로 만들지 않는다) 본문만 로컬 캐시에 채워 넣는다.

  1순위: requests + trafilatura (빠름, 대부분의 사이트에서 동작)
  2순위: Playwright 렌더링 (JS 렌더링 사이트 — NHN Cloud 사례처럼
         trafilatura가 빈 본문/템플릿 placeholder만 뽑을 때)

결과는 data/work/tech_blog_engineering_focus_29/manual_content/<회사>.json
(로컬 전용, article_id 기준 병합 — 이미 있는 본문은 다시 안 가져옴).

사용법:
  python3 fetch_article_content.py
  python3 fetch_article_content.py --company "가비아" --company "구름"
  python3 fetch_article_content.py --skip-playwright   # 빠른 1차 패스만
"""

import argparse
import json
import time

from pathlib import Path

import requests
import trafilatura


PROJECT_ROOT = Path(__file__).resolve().parents[4]

RESEARCH_DIR = (
    PROJECT_ROOT
    / "data"
    / "research"
    / "tech_blog_engineering_focus_29"
)

CONTENT_DIR = (
    PROJECT_ROOT
    / "data"
    / "work"
    / "tech_blog_engineering_focus_29"
    / "manual_content"
)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36"
    )
}

TIMEOUT = 15
MIN_LEN = 300
REQUEST_DELAY = 0.3


def safe_filename(name):
    return name.replace("/", "_").replace(" ", "_")


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def save_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)

    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def load_all_companies():
    companies = []

    for path in sorted(RESEARCH_DIR.glob("group*_areas.json")):
        companies.extend(load_json(path))

    return companies


def load_evidence_by_company(company_allowlist=None):
    by_company = {}

    for company_obj in load_all_companies():
        company = company_obj["company"]

        if company_allowlist and company not in company_allowlist:
            continue

        seen = {}

        for area in company_obj.get("areas") or []:
            for ev in area.get("evidence") or []:
                article_id = ev.get("article_id")

                if not article_id or article_id in seen:
                    continue

                seen[article_id] = {
                    "article_id": article_id,
                    "title": ev.get("title", ""),
                    "url": ev.get("url", ""),
                }

        if seen:
            by_company[company] = list(seen.values())

    return by_company


def load_cached(company):
    path = CONTENT_DIR / f"{safe_filename(company)}.json"

    if not path.exists():
        return {}

    return {item["article_id"]: item["content"] for item in load_json(path)}


def fetch_via_requests(session, url):
    try:
        response = session.get(url, timeout=TIMEOUT)
    except requests.RequestException as exc:
        return None, str(exc)[:100]

    if not response.ok:
        return None, f"HTTP {response.status_code}"

    # Content-Type 헤더에 charset이 없으면 requests는 RFC 2616 기본값인
    # ISO-8859-1로 잘못 추측한다(예: oliveyoung.tech, 라인플러스 블로그 등
    # "Content-Type: text/html"만 있고 charset이 없는 사이트). 실제로는 거의
    # 항상 UTF-8이라, 헤더에 charset이 없을 때만 바이트 기반 추측
    # (apparent_encoding)으로 덮어써 mojibake를 막는다.
    if "charset" not in (response.headers.get("Content-Type") or "").lower():
        response.encoding = response.apparent_encoding

    content = trafilatura.extract(
        response.text, include_comments=False, favor_precision=True
    )
    content = (content or "").strip()

    if len(content) < MIN_LEN:
        return None, "본문 추출 실패 또는 너무 짧음"

    return content, None


def fetch_via_playwright(browser, url):
    from bs4 import BeautifulSoup

    context = browser.new_context(user_agent=HEADERS["User-Agent"], locale="ko-KR")
    page = context.new_page()

    try:
        try:
            page.goto(url, wait_until="networkidle", timeout=30000)
        except Exception:
            pass

        page.wait_for_timeout(1500)
        html = page.content()
    except Exception as exc:  # noqa: BLE001
        context.close()
        return None, str(exc)[:100]

    context.close()

    content = trafilatura.extract(html, include_comments=False, favor_precision=True)
    content = (content or "").strip()

    if "{{" in content[:200] or len(content) < MIN_LEN:
        soup = BeautifulSoup(html, "html.parser")
        text = soup.get_text(" ", strip=True)

        if len(text) >= MIN_LEN:
            content = text

    if len(content) < MIN_LEN:
        return None, "렌더링 후에도 본문 추출 실패"

    return content, None


def main():
    parser = argparse.ArgumentParser(
        description="Area evidence 게시글의 본문 전체를 로컬에 캐시한다"
    )
    parser.add_argument(
        "--company",
        action="append",
        default=None,
        help="이 회사만 대상으로 (반복 지정 가능, 기본: 전부)",
    )
    parser.add_argument(
        "--skip-playwright",
        action="store_true",
        help="requests+trafilatura 1차 패스만 하고 Playwright 폴백은 건너뛴다",
    )
    args = parser.parse_args()

    company_allowlist = set(args.company) if args.company else None

    by_company = load_evidence_by_company(company_allowlist)

    session = requests.Session()
    session.headers.update(HEADERS)

    total_target = sum(len(v) for v in by_company.values())
    total_fetched = 0
    total_failed = 0
    needs_playwright = []

    print(f"대상: {len(by_company)}개 회사, {total_target}건")
    print()

    for company in sorted(by_company.keys()):
        articles = by_company[company]
        cached = load_cached(company)
        missing = [a for a in articles if a["article_id"] not in cached]

        if not missing:
            continue

        print(f"[{company}] 캐시 없음 {len(missing)}건 (전체 {len(articles)}건)")

        new_content = {}

        for article in missing:
            content, error = fetch_via_requests(session, article["url"])

            if content:
                new_content[article["article_id"]] = content
                total_fetched += 1
            else:
                needs_playwright.append((company, article))
                total_failed += 1

            time.sleep(REQUEST_DELAY)

        if new_content:
            cached.update(new_content)
            out_path = CONTENT_DIR / f"{safe_filename(company)}.json"
            merged = [
                {"article_id": k, "content": v} for k, v in sorted(cached.items())
            ]
            save_json(out_path, merged)
            print(f"  1차(requests) 성공 {len(new_content)}건 저장")

    if needs_playwright and not args.skip_playwright:
        print()
        print(f"Playwright 폴백 대상: {len(needs_playwright)}건")

        from playwright.sync_api import sync_playwright

        pw_fetched = 0
        pw_failed = []

        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)

            by_company_pw = {}

            for company, article in needs_playwright:
                by_company_pw.setdefault(company, []).append(article)

            for company, articles in by_company_pw.items():
                cached = load_cached(company)
                new_content = {}

                for index, article in enumerate(articles, start=1):
                    content, error = fetch_via_playwright(browser, article["url"])

                    if content:
                        new_content[article["article_id"]] = content
                        pw_fetched += 1
                    else:
                        pw_failed.append(
                            {**article, "company": company, "reason": error}
                        )

                    if index % 20 == 0:
                        print(f"  [{company}] {index}/{len(articles)}")

                if new_content:
                    cached.update(new_content)
                    out_path = CONTENT_DIR / f"{safe_filename(company)}.json"
                    merged = [
                        {"article_id": k, "content": v}
                        for k, v in sorted(cached.items())
                    ]
                    save_json(out_path, merged)
                    print(
                        f"  [{company}] Playwright 성공 "
                        f"{len(new_content)}/{len(articles)}건 저장"
                    )

            browser.close()

        total_fetched += pw_fetched
        total_failed = len(pw_failed)

        if pw_failed:
            save_json(
                CONTENT_DIR / "_fetch_failures.json",
                pw_failed,
            )

    print()
    print("=" * 60)
    print("완료")
    print("=" * 60)
    print("성공:", total_fetched)
    print("실패:", total_failed)

    if total_failed:
        print(
            "실패 목록:",
            CONTENT_DIR / "_fetch_failures.json"
            if not args.skip_playwright
            else "(Playwright 패스 생략 — 실패 목록 없음, 재실행 시 자동 재시도)",
        )


if __name__ == "__main__":
    main()
