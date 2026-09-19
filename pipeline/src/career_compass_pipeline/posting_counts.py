"""Area × 채용 공고 매칭 결과에서 Area별 공고 건수를 읽습니다.

입력은 ``pipeline/experiments/area_postings_match`` 가 만든 커밋된 JSON
(``data/research/area_postings_match/json/{company_id}.json``) 입니다.
공고 원본(``data/work``)은 읽지 않으므로 재수집 없이 결정적으로 동작합니다.
"""

from __future__ import annotations

import json
from pathlib import Path


def load_posting_counts(match_dir: Path, company_name: str) -> dict[str, int] | None:
    """``Area id → posting_count`` 맵을 돌려줍니다.

    파일명(``company_id``)은 게시 slug와 다른 회사가 있어(예: ``gsretail`` ↔
    ``gs-retail``) 회사 **한국어 이름**으로 찾습니다. 게시 index 와 Area 원본이
    같은 이름을 쓰므로 안정적인 키입니다.

    Args:
        match_dir: ``data/research/area_postings_match/json`` 디렉터리.
        company_name: 회사 한국어 이름 (예: ``"CJ올리브영"``).

    Returns:
        매칭 파일이 없으면 ``None`` — 호출자는 ``counts.job`` 을 생략합니다.
    """
    for path in sorted(match_dir.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        if payload.get("company") != company_name:
            continue
        return {
            area["area_id"]: area["posting_count"]
            for area in payload.get("areas", [])
            if isinstance(area.get("posting_count"), int)
            and not isinstance(area.get("posting_count"), bool)
        }
    return None


def load_posting_tokens(match_dir: Path, company_name: str) -> dict[str, list[str]]:
    """``Area id → matched_name_tokens`` 맵을 돌려줍니다.

    공고 건수는 Area **원래 이름**의 토큰으로 공고를 매칭해 센 값입니다.
    게시본의 label 은 직무별로 다시 붙인 이름(role_relabel ④)이라, 토큰이
    label 에 하나도 없으면 그 숫자의 근거가 칩 이름과 이어지지 않습니다.
    ``label_grounds_count`` 가 그 판정에 이 토큰을 씁니다.

    매칭 파일이 없으면 빈 맵입니다.
    """
    for path in sorted(match_dir.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        if payload.get("company") != company_name:
            continue
        return {
            area["area_id"]: [t for t in area.get("matched_name_tokens", []) if isinstance(t, str)]
            for area in payload.get("areas", [])
        }
    return {}


def label_grounds_count(label: str, tokens: list[str] | None) -> bool:
    """공고 건수를 이 칩 이름(``label``)에 붙여도 되는가.

    매칭에 쓴 토큰이 label 에 하나라도 있으면 True 입니다. 토큰 정보가 없으면
    (``tokens is None``) 판정할 수 없으므로 True 로 두어 기존 동작을 유지합니다.
    """
    if tokens is None:
        return True
    return any(token in label for token in tokens)


def apply_posting_counts(
    analysis: dict,
    posting_counts: dict[str, int],
    posting_tokens: dict[str, list[str]] | None = None,
) -> int:
    """이미 게시된 Analysis의 ``domains[].counts.job`` 만 채웁니다 (제자리 수정).

    제안·근거는 건드리지 않습니다. 도메인 id 는 ``dom-`` + Area id 이므로
    접두사를 떼어 맵을 조회하고, 맵에 없는 도메인은 그대로 둡니다.

    주의: ``build_domains`` 는 domain id 가 충돌하면 ``-2``, ``-3`` 을 붙이는데
    (``build_domains`` 는 Area id 로 직접 조회), 이 함수는 id 에서 역산하므로
    접미사가 붙은 도메인은 조용히 건너뜁니다. 지금은 게시본에 충돌 접미사가
    0건이고 Area id 가 회사 slug 기반이라 안 터지지만, 이 전제가 깨지면
    두 경로의 결과가 갈립니다.

    ``posting_tokens`` 가 있으면 칩 이름(label)에 매칭 토큰이 하나도 없는
    도메인의 ``job`` 은 채우지 않고, 이미 있으면 지웁니다 — 이름과 근거가
    이어지지 않는 숫자를 "이 이름의 공고 N건" 으로 읽히지 않게 합니다.
    공고 0건은 칩에 표시되지 않으므로 이 판정 대상이 아닙니다.

    Returns:
        ``job`` 을 채우거나 바꾸거나 지운 도메인 수.
    """
    changed = 0
    for domain in analysis.get("domains", []):
        area_id = str(domain.get("id", "")).removeprefix("dom-")
        if area_id not in posting_counts:
            continue
        count = posting_counts[area_id]
        if (
            posting_tokens is not None
            and count > 0
            and not label_grounds_count(domain.get("label", ""), posting_tokens.get(area_id))
        ):
            if "job" in domain["counts"]:
                del domain["counts"]["job"]
                changed += 1
            continue
        if domain["counts"].get("job") != count:
            domain["counts"]["job"] = count
            changed += 1
    return changed
