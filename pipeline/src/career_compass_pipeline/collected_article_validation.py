"""#243의 "글 레코드" 하나를 받아 3상태 검증 결과를 돌려줍니다.

A(`run_incremental.py`)가 새로 수집한 글 레코드마다 이 결과를 `validation`
필드에 붙입니다(#240 23:00 회의 안건 3). 레코드 형식은
``pipeline/experiments/incremental_collect/README.md``의 "글 레코드 형식"을
따릅니다.

이 단계의 레코드에는 아직 engineering_focus(요약)가 없습니다 — 제안 생성은
수집 다음 단계라서입니다. 그래서 여기서는 요약↔원문 근거 측정
(``career_compass_pipeline.grounding``)을 하지 않습니다. 그 체크는 이미
engineering_focus가 있는 게시본 재검증(#145 15조합)과 C의 GPT 비교에서
씁니다 — 거긴 ``grounding.is_grounded()``를 직접 씁니다.

판정:

  unknown — 원문을 신뢰할 수 없거나(위젯·403·추출 실패·비한국어) 날짜를
            몰라서(needs_review) 판단 자체를 할 수 없는 경우. 탈락이 아니다.
  fail    — 원문은 있지만 검증 규칙에 걸리는 경우(요약체 오염, 12개월 초과,
            404/410로 죽은 링크).
  pass    — 위 둘 다 아님.

404·410은 "확인 불가"가 아니라 "썩은 근거"라 fail로 본다(A 리뷰, PR #243).
A의 레코드가 본문 요청이 404·410이면 ``extraction: "gone"``을 내린다.
"""

from __future__ import annotations

from datetime import UTC, datetime

from career_compass_pipeline.content_contamination import looks_like_summary
from career_compass_pipeline.grounding import MIN_HANGUL_RATIO, hangul_ratio

MAX_AGE_DAYS = 365

# A의 extraction 값 그대로 재사용 — 같은 걸 두 단어로 안 부른다. "gone"(404·410)은
# 판단 불가가 아니라 확정된 실패라 fail 쪽 코드(http_404)로 따로 뺀다.
_UNUSABLE_EXTRACTIONS = frozenset({"not_article", "short", "blocked", "failed"})
_EXTRACTION_REASON_CODES = {"gone": "http_404"}
_UNKNOWN_REASON_CODES = frozenset(
    {"needs_review", "non_korean", "no_original", *_UNUSABLE_EXTRACTIONS}
)


def validate_collected_article(record: dict, *, as_of: datetime) -> dict:
    """``record``(#243 글 레코드 하나)를 검증해 ``{"status", "reasons"}``를 돌려준다.

    Args:
        record: #243 "글 레코드 형식"을 따르는 dict.
        as_of: 신선도(12개월) 판정 기준 시각.

    Returns:
        ``status``는 "pass" | "fail" | "unknown". ``reasons``는 코드 문자열 리스트,
        여러 개 걸리면 전부 담는다(``status``가 "pass"면 항상 빈 리스트).
    """
    reasons: list[str] = []

    if record.get("status") == "needs_review":
        reasons.append("needs_review")

    extraction = record.get("extraction")
    if extraction is None:
        reasons.append("no_original")
    elif extraction in _EXTRACTION_REASON_CODES:
        reasons.append(_EXTRACTION_REASON_CODES[extraction])
    elif extraction in _UNUSABLE_EXTRACTIONS:
        reasons.append(extraction)

    # content가 있어도 extraction이 "ok"가 아니면 그 content는 못 믿는다 — 위젯
    # (not_article)이나 300자 미만 조각(short)이 우연히 요약체 어미로 끝나면
    # "요약체 오염"으로 fail 시키는 셈이라 "모름 ≠ 탈락"과 어긋난다(C·A 리뷰).
    content = record.get("content")
    if extraction == "ok" and content:
        if hangul_ratio(content) < MIN_HANGUL_RATIO:
            reasons.append("non_korean")
        elif looks_like_summary(content):
            reasons.append("summary_like")

    published_at = record.get("published_at")
    if published_at:
        published = datetime.fromisoformat(published_at)
        if (as_of - published).days > MAX_AGE_DAYS:
            reasons.append("older_than_12m")

    if not reasons:
        return {"status": "pass", "reasons": []}

    status = "unknown" if all(r in _UNKNOWN_REASON_CODES for r in reasons) else "fail"
    return {"status": status, "reasons": reasons}


def utcnow() -> datetime:
    return datetime.now(UTC)
