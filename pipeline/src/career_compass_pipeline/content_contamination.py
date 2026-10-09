"""``manual_content`` 캐시가 원문이 아니라 AI 요약체로 채워졌는지 탐지합니다.

브라우징 가능한 채팅 UI(claude.ai/Grok)에게 게시글 URL을 열어 본문을
"요약하지 말고 거의 그대로" 옮겨 적으라고 지시해도(``export_content_focus_prompts.py``
참고), 지시를 어기고 3인칭 요약체로 재구성한 ``content``가 섞여 들어온 사례가
있었습니다 (issue #145). 예:

  캐시: "문서는 Document→Section→Para 구조로 모델링하고..." (요약, "→"는 원문에 없음)
  원문: "Document 는 여러 개의 Section 으로 구성되어 있고, Section 은..."

이 모듈은 그 오염 패턴을 결정적으로(LLM 없이) 탐지합니다 — #145의 수동 스캔에서
검증된 휴리스틱을 코드로 고정한 것입니다: 첫 문장이 "~다룬다.", "~사례다." 같은
3인칭 요약형 어미로 끝나면 의심합니다.

**완벽한 탐지가 아닙니다.** 첫 문장의 표면적 어미만 보는 휴리스틱이라 이 패턴을
피해 가는 요약이나, 우연히 같은 어미로 끝나는 실제 원문(드묾)에서 오탐할 수
있습니다. 그래도 회사 단위로 비율을 보면(#145처럼) 오염 여부를 빠르게 걸러낼 수
있고, 근거 인용 검증(``proposal_validator``)이 신뢰하는 "원문"의 품질을 저장
시점에 한 번 더 확인하는 방어선으로 씁니다.

"합니다체" 요약("~를 다룹니다.", "~를 소개합니다.")은 일부러 ``SUMMARY_ENDINGS``에
넣지 않았습니다. 원문 도입부("저희 팀은 ~를 소개합니다.")에도 흔히 쓰여서, 넣으면
정상 원문을 오탐할 위험이 "~다룬다." 류보다 큽니다.

LLM 호출 없음, 결정적(deterministic) 문자열 검사.
"""

from __future__ import annotations

import re

# #145 수동 스캔에서 확인된 오염 패턴 — 3인칭 요약형 어미.
# 게시글 저자가 1인칭/구체적 서술로 시작하는 대신, 제3자가 그 글을 요약해
# 소개하는 문장으로 시작하는 경우입니다.
SUMMARY_ENDINGS: tuple[str, ...] = (
    "다룬다.",
    "사례다.",
    "설명한다.",
    "정리한다.",
    "소개한다.",
    "보여준다.",
    "분석한다.",
    "검토한다.",
    "알아본다.",
    "과정이다.",
    "경험이다.",
    "내용이다.",
)

#145 리뷰(PR #244)에서 발견: "Node.js 기반 서버의 메모리 누수 대응 경험을
# 다룬다."처럼 기술 블로그 첫 문장에 Node.js·v1.2·3.5배 같은 표기가 있으면
# 마침표마다 끊어서 "Node."에서 잘려 요약 어미(#145 패턴)를 놓친다. 문장부호
# 뒤에 공백이나 문자열 끝이 올 때만 문장 경계로 본다.
_SENTENCE_BOUNDARY_RE = re.compile(r"[.!?](?=\s|$)|\n")


def first_sentence(content: str) -> str:
    """``content``의 첫 문장(또는 첫 줄)을 문장부호 포함해서 돌려줍니다.

    문장 경계(``.``, ``!``, ``?`` 뒤에 공백/문자열 끝, 또는 줄바꿈) 중 가장
    먼저 나오는 것까지 자릅니다. ``Node.js``, ``v1.2`` 처럼 문장부호 뒤에
    공백이 아닌 문자가 오면 경계로 보지 않습니다. 경계가 없으면(문장부호
    없는 한 줄이면) 전체 문자열을 돌려줍니다.

    Args:
        content: 검사할 본문. 앞뒤 공백은 무시합니다.

    Returns:
        첫 문장. ``content`` 가 비어 있으면 빈 문자열.
    """
    stripped = content.strip()
    match = _SENTENCE_BOUNDARY_RE.search(stripped)
    if match is None:
        return stripped
    return stripped[: match.end()].rstrip()


def looks_like_summary(content: str) -> bool:
    """``content`` 가 원문이 아니라 3인칭 요약체로 재구성됐을 가능성이 있으면 True.

    Args:
        content: 검사할 본문 (article의 ``content`` 필드).

    Returns:
        첫 문장이 :data:`SUMMARY_ENDINGS` 중 하나로 끝나면 True.
    """
    return first_sentence(content).endswith(SUMMARY_ENDINGS)


def contamination_ratio(contents: list[str]) -> float:
    """게시글 본문 목록 중 요약체로 의심되는 비율(0.0~1.0).

    빈 목록이면 0.0을 돌려줍니다 (오염 없음이 아니라 "판단할 근거 없음"과
    같지만, 호출부가 개수 0을 따로 확인하지 않아도 되도록 0.0으로 둡니다).
    """
    if not contents:
        return 0.0
    flagged = sum(1 for c in contents if looks_like_summary(c))
    return flagged / len(contents)
