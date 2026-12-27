"""증분 수집의 본 글 장부 — 다음 수집이 지난 수집 이후 글만 "새 글" 로 세게 합니다 (#274 ⑧).

전에는 "이미 본 글" 을 영역 파일(``group*_areas.json``)의 근거로만 셌습니다. 그러면
영역에 붙은 글만 본 글이 되고, ③ 요약에서 걸러진 홍보 글이나 ④ 에서 어느 영역에도
안 붙은 글은 다음 수집에 또 새 글로 나옵니다. 매번 다시 요약(API 비용)되고 다시 걸러집니다.

그래서 장부를 영역 파일과 따로 둡니다. 수집한 글 가운데 **결론이 난 글**은 그 뒤 단계에서
거르든 붙이든 상관없이 장부에 적습니다.

- 결론이 난 글: 본문을 받았거나(``ok``) · 죽은 링크(``gone``) · 본문이 아닌 위젯(``not_article``)
- 다시 시도할 글: 본문을 못 받은 글(``blocked`` · ``short`` · ``failed``). 기준일이 앞으로
  당겨져도 다음 수집에서 빠지지 않게 ``retry`` 에 따로 둡니다
- 날짜를 모르는 글(``needs_review``)은 어디에도 적지 않습니다. 날짜가 없어 기준일에
  걸리지 않으니 다음 수집에도 그대로 다시 나옵니다

기준일은 그 회사의 마지막 수집 시각에서 ``SINCE_MARGIN_DAYS`` 를 뺀 날입니다. 중복은 장부가
막으니, RSS 에 늦게 올라온 글을 놓치지 않게 여유를 둡니다.

마지막 수집 시각은 회사마다 따로 둡니다(``last_runs``). 갱신 루프는 한 번에 한 회사만 끝까지
돌 수 있어서, 루프를 거치지 않은 회사의 글까지 본 글로 적으면 그 글은 다음 수집에서 새 글로
나오지 않고 화면에 반영될 길이 없어집니다(#274 C 리뷰). 그래서 합칠 때 회사를 고릅니다.

LLM 호출 없음, 결정적(deterministic).
"""

from __future__ import annotations

from collections.abc import Iterable
from datetime import datetime, timedelta

SETTLED_EXTRACTIONS = frozenset({"ok", "gone", "not_article"})
RETRY_EXTRACTIONS = frozenset({"blocked", "short", "failed"})
SINCE_MARGIN_DAYS = 7
BASELINE_RUN = "baseline"


def empty_ledger() -> dict:
    return {"last_runs": {}, "articles": {}, "retry": {}}


def is_settled(record: dict) -> bool:
    """결론이 난 글인가. 장부에 적어 다음 수집에서 다시 보지 않습니다."""
    return record.get("status") == "new" and record.get("extraction") in SETTLED_EXTRACTIONS


def needs_retry(record: dict) -> bool:
    """본문을 못 받아 다음 수집에서 다시 시도할 글인가."""
    return record.get("status") == "new" and record.get("extraction") in RETRY_EXTRACTIONS


def seen_ids(ledger: dict) -> set[str]:
    return set(ledger.get("articles", {}))


def retry_ids(ledger: dict) -> set[str]:
    return set(ledger.get("retry", {}))


def default_since(ledger: dict, company: str, fallback: str) -> tuple[str, str]:
    """(기준일, 출처). 장부에 그 회사의 마지막 수집이 있으면 그 날에서 여유를 뺀 날, 없으면 ``fallback``."""
    last_run = ledger.get("last_runs", {}).get(company)
    if not last_run:
        return fallback, "default"
    as_of = datetime.fromisoformat(last_run["as_of"])
    return (as_of - timedelta(days=SINCE_MARGIN_DAYS)).date().isoformat(), "seen_ledger"


def merge_run(
    ledger: dict,
    records: Iterable[dict],
    *,
    run_id: str,
    as_of: str,
    companies: Iterable[str],
    baseline_ids: Iterable[str] = (),
) -> dict:
    """한 번의 수집 결과 가운데 ``companies`` 의 글만 장부에 합칩니다. ``ledger`` 를 고치고 건수를 돌려줍니다.

    다른 회사의 글은 적지 않고(``other_company``), 마지막 수집 시각도 ``companies`` 에만
    남깁니다. 처음 쓰는 장부에는 기준선(9월 근거)도 함께 적습니다. ⑦ 이 영역 파일에서 근거를
    빼도 그 글이 새 글로 되살아나지 않게 하려는 것입니다. 마지막 수집 시각은 뒤로 가지 않습니다.
    """
    companies = set(companies)
    articles = ledger.setdefault("articles", {})
    retry = ledger.setdefault("retry", {})
    last_runs = ledger.setdefault("last_runs", {})
    counts = {"baseline": 0, "settled": 0, "retry": 0, "skipped": 0, "already_seen": 0, "other_company": 0}

    for aid in baseline_ids:
        if aid not in articles:
            articles[aid] = {"run_id": BASELINE_RUN}
            counts["baseline"] += 1

    for record in records:
        aid = record["article_id"]
        if record.get("company") not in companies:
            counts["other_company"] += 1
        elif is_settled(record):
            retry.pop(aid, None)
            if aid in articles:
                counts["already_seen"] += 1
                continue
            articles[aid] = {
                "company": record.get("company"),
                "run_id": run_id,
                "extraction": record.get("extraction"),
            }
            counts["settled"] += 1
        elif needs_retry(record) and aid not in articles:
            retry[aid] = {
                "company": record.get("company"),
                "run_id": run_id,
                "extraction": record.get("extraction"),
                "published_at": record.get("published_at"),
            }
            counts["retry"] += 1
        else:
            counts["skipped"] += 1

    for company in companies:
        last_run = last_runs.get(company)
        if not last_run or datetime.fromisoformat(as_of) > datetime.fromisoformat(last_run["as_of"]):
            last_runs[company] = {"run_id": run_id, "as_of": as_of}
    ledger["last_runs"] = dict(sorted(last_runs.items()))
    ledger["articles"] = dict(sorted(articles.items()))
    ledger["retry"] = dict(sorted(retry.items()))
    return counts
