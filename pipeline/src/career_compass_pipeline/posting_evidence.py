"""Area 에 붙은 채용 공고를 **제목**으로 근거(``source: "job"``)에 올립니다.

``posting_counts.py`` 는 Area 별 공고 **건수**만 다룹니다. 건수는 칩에
``공고 N건`` 으로 보이지만 그 N 이 어느 공고인지 확인할 길이 없었습니다.
이 모듈이 제목을 올립니다.

**링크는 개별 공고가 아니라 회사 채용 페이지로 겁니다.** 공고는 내려가는데
게시본은 정적으로 한 번 만들어 두는 것이라, permalink 를 박아 두면 시간이
갈수록 죽은 링크만 남습니다. 실제로 수집(2026-09-11~15) 후 닷새 만에 만료를
판정할 수 있는 57건 중 5건이 이미 마감됐고, 나머지 310건은 ``due_date`` 가 없어
만료 판정 자체가 안 됩니다. 근거를 눌렀는데 404 가 뜨면 근거를 붙인 게 오히려
신뢰를 깎습니다. 채용 페이지는 안 썩습니다 (#210).

**그 주소는 이 모듈이 고르지 않습니다.** 부르는 쪽이 ``careers_url`` 로
넘깁니다 — 출처는 ``data/published/index.json`` 의 ``careersUrl`` 하나입니다.
사람이 30곳을 직접 열어 확인한 값이고(#216), 그중 8곳은 크롤러가 쓴 주소가
목록 페이지가 아니어서 사람이 고친 것입니다. 공고 표(``postings/*.json``)에
주소를 같이 적어 두면 사본이 둘이 되어 조용히 어긋납니다. 실제로 그렇게 두었을
때 18곳 중 5곳이 index 와 달랐습니다.

그래서 이 모듈이 만드는 ``Evidence`` 는 뜻이 이렇습니다 —
**"수집 시점에 이 회사 채용 페이지에 이런 제목의 공고가 있었다."**
지금 그 공고가 열려 있다고는 말하지 않습니다. 그래서 ``collectedAt`` 을 함께
싣고 화면이 "2026-09-11 기준" 이라고 적습니다.

입력은 ``data/research/area_postings_match/postings/{company_id}.json`` 입니다.
``posting_counts`` 와 같은 약속을 지킵니다 — **공고 원본(``data/work``)은 읽지
않습니다.** 원본에서 표를 뽑는 일은 ``area_postings_match`` 실험의
``export_area_postings.py`` 가 따로 하고, 그 산출물만 커밋합니다.

**``counts.job`` 도 이 표에서 셉니다.** 전에는 건드리지 않았는데, 그러면 칩과
목록이 다른 숫자를 봅니다 — 매칭 결과(``posting_count``)는 회사명 접두사로만
걸린 공고까지 세고, 이 표는 그것을 걸러 낸 뒤라서입니다. 실제로 메가존클라우드
한 영역이 칩에서는 143건인데 목록은 14건이었습니다. 숫자만 있을 때는 안 보이던
어긋남이, 바로 아래에 제목을 펼치면서 한 화면에 두 숫자로 드러났습니다.

사본을 맞추는 대신 **세는 곳을 하나로** 합칩니다. 표가 있는 영역에서는
``counts.job`` 이 그 영역의 ``ev-job-`` 근거 수와 **같아야 하고**, 이 등식은
``analysis_validation`` 이 지킵니다. 표가 없는 회사의 ``counts.job`` 은
``apply_posting_counts`` 몫으로 그대로 둡니다.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
from typing import Any

from career_compass_pipeline.posting_counts import label_grounds_count

JsonObject = dict[str, Any]

EVIDENCE_ID_PREFIX = "ev-job-"
_EVIDENCE_ID_HASH_BYTES = 8  # → 16진수 16자. 블로그 ``ev-`` 와 같은 길이입니다.


def posting_evidence_id(company_id: str, opening_id: str) -> str:
    """공고 하나의 결정적인 evidence id.

    블로그 근거는 ``ev-`` + 본문 해시(article_id)라 내용이 같으면 id 가 같습니다.
    공고에는 그런 내용 해시가 없어서 ``(회사, 공고 id)`` 로 만듭니다 — 제목을
    넣지 않는 이유는, 회사가 공고 제목을 고쳤을 때 같은 공고가 다른 근거로
    보이면 안 되기 때문입니다. 같은 공고면 같은 id 여야 백필이 멱등합니다.

    접두사를 ``ev-job-`` 으로 갈라 둡니다. 블로그 id 는 ``ev-`` + 16진수 16자라
    ``ev-job-`` 과 길이·모양이 달라 섞일 수 없고, 백필이 "내가 만든 근거" 만
    골라 다시 만들 수 있습니다.
    """
    digest = hashlib.blake2b(
        f"{company_id}\n{opening_id}".encode(),
        digest_size=_EVIDENCE_ID_HASH_BYTES,
    ).hexdigest()
    return f"{EVIDENCE_ID_PREFIX}{digest}"


def load_area_postings(postings_dir: Path, company_name: str) -> JsonObject | None:
    """회사 하나의 공고 표를 돌려줍니다.

    ``load_posting_counts`` 와 같은 이유로 회사 **한국어 이름**으로 찾습니다 —
    파일명(``company_id``)이 게시 slug 와 다른 회사가 있습니다 (``gsretail`` ↔
    ``gs-retail``).

    Returns:
        표가 없으면 ``None`` — 호출자는 그 회사를 건너뜁니다.
    """
    if not postings_dir.is_dir():
        return None
    for path in sorted(postings_dir.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        if payload.get("company") == company_name:
            return payload
    return None


def _published_at(open_date: Any) -> str:
    """``open_date`` 에서 ``YYYY-MM-DD`` 만 건져 냅니다. 못 건지면 빈 문자열.

    ``Evidence.publishedAt`` 은 "알 수 없으면 빈 문자열" 이 문서화된 계약입니다
    (``analysis_validation`` 참고). 공고의 ``open_date`` 는 사이트마다 모양이
    제각각이라 — ``20260901``, ``2026-09-03T01:00:00.000Z``,
    ``2026-08-18 00:00:00`` — 앞 10자가 ``YYYY-MM-DD`` 인 것만 씁니다. 화면이
    연월까지만 보여 주므로 틀린 날짜를 적느니 비웁니다.
    """
    if not isinstance(open_date, str) or len(open_date) < 10:
        return ""
    head = open_date[:10]
    parts = head.split("-")
    if len(parts) != 3:
        return ""
    if [len(part) for part in parts] != [4, 2, 2]:
        return ""
    if not all(part.isdigit() for part in parts):
        return ""
    return head


def _evidence_record(
    company_id: str, posting: JsonObject, careers_url: str, collected_at: str
) -> JsonObject:
    """공고 하나를 ``Evidence`` 한 건으로 옮깁니다.

    ``url`` 이 공고 permalink 가 아니라 **회사 채용 페이지**입니다. 같은 회사의
    공고 근거는 전부 같은 ``url`` 을 갖습니다 — 그래서 화면은 제목마다 링크를
    걸지 않습니다. 나갈 문은 칩 아래 ``CareersLink`` 하나이고, 그쪽도 이 값과
    같은 ``index.json`` 의 ``careersUrl`` 을 씁니다.
    """
    record = {
        "id": posting_evidence_id(company_id, str(posting["opening_id"])),
        "title": posting["title"],
        "publishedAt": _published_at(posting.get("open_date")),
        "source": "job",
        "url": careers_url,
    }
    if collected_at:
        record["collectedAt"] = collected_at
    return record


def apply_posting_evidence(
    analysis: JsonObject,
    area_postings: JsonObject,
    careers_url: str,
    posting_tokens: dict[str, list[str]] | None = None,
) -> int:
    """게시된 Analysis 에 공고 근거를 더합니다 (제자리 수정).

    ``careers_url`` 은 **부르는 쪽이** 넘깁니다. ``index.json`` 의
    ``careersUrl`` 을 그대로 쓰세요 — 모듈 문서 참고. 공고 표에는 주소가 없습니다.

    바꾸는 것은 셋입니다 — ``evidence[]`` 에 ``source: "job"`` 항목을 더하고,
    해당 ``domains[].evidenceIds`` 에 그 id 를 달고, **표에 있는 영역의
    ``counts.job`` 을 그 수로 맞춥니다.** 제안과 블로그 근거는 건드리지 않습니다.

    ``counts.job`` 을 맞추는 범위는 **표에 있고 게이트를 통과한 영역뿐**입니다.
    게이트에 걸린 영역은 ``apply_posting_counts`` 가 이미 ``job`` 키를 지웠으니
    그대로 두고, 표가 없는 회사도 손대지 않습니다 — 이 함수가 모르는 수를
    0 으로 덮어쓰면 "아직 안 뽑았다" 가 "뽑았는데 없다" 로 바뀝니다.

    ``posting_tokens`` 가 있으면 ``apply_posting_counts`` 와 **같은 게이트**를
    씁니다. 칩 이름에 매칭 토큰이 하나도 없어서 ``counts.job`` 이 지워진 영역에
    제목만 붙이면, 그 게이트가 막으려던 "이름과 근거가 이어지지 않는 숫자" 가
    제목 목록 모양으로 되돌아옵니다.

    여러 번 돌려도 결과가 같습니다. 이 함수가 관리하는 범위(``ev-job-`` 근거)를
    매번 통째로 다시 만들기 때문에, 표에서 빠진 공고는 근거에서도 빠집니다.

    Returns:
        실제로 바뀐 곳의 수. 0 이면 파일을 쓸 이유가 없습니다.
    """
    company_id = area_postings["company_id"]
    collected = area_postings.get("collected_at", "")
    by_area = {area["area_id"]: area["postings"] for area in area_postings.get("areas", [])}

    wanted: dict[str, JsonObject] = {}
    changed = 0

    for domain in analysis.get("domains", []):
        area_id = str(domain.get("id", "")).removeprefix("dom-")
        postings = by_area.get(area_id, [])
        gated = (
            bool(postings)
            and posting_tokens is not None
            and not label_grounds_count(domain.get("label", ""), posting_tokens.get(area_id))
        )
        if gated:
            postings = []

        # 같은 공고가 한 영역에 두 번 걸릴 수 있습니다(제목 토큰이 여러 번
        # 겹칠 때). id 로 모으면 겹침이 사라집니다 — ``evidenceIds`` 에 중복이
        # 있으면 검증이 잡습니다.
        by_id = {
            record["id"]: record
            for record in (
                _evidence_record(company_id, posting, careers_url, collected)
                for posting in postings
            )
        }
        wanted.update(by_id)

        kept = [
            evidence_id
            for evidence_id in domain.get("evidenceIds", [])
            if not evidence_id.startswith(EVIDENCE_ID_PREFIX)
        ]
        # 블로그 근거를 앞에 두고 공고를 뒤에 붙입니다. 화면이 순서를 그대로
        # 쓰지는 않지만, diff 가 "뒤에 더했다" 로만 보이는 편이 읽기 쉽습니다.
        next_ids = kept + sorted(by_id)
        if next_ids != domain.get("evidenceIds"):
            domain["evidenceIds"] = next_ids
            changed += 1

        # 칩 숫자를 목록과 같은 출처에서 셉니다. 위 docstring 참고.
        if area_id in by_area and not gated:
            counts = domain.setdefault("counts", {})
            if counts.get("job") != len(by_id):
                counts["job"] = len(by_id)
                changed += 1

    evidence = analysis.get("evidence") or []
    before = [e for e in evidence if str(e.get("id", "")).startswith(EVIDENCE_ID_PREFIX)]
    others = [e for e in evidence if not str(e.get("id", "")).startswith(EVIDENCE_ID_PREFIX)]
    after = [wanted[key] for key in sorted(wanted)]
    if before != after:
        analysis["evidence"] = others + after
        # id 는 그대로인데 제목·주소만 바뀐 경우가 있습니다. 도메인이 안 바뀌어도
        # 파일은 써야 합니다.
        changed = changed or 1

    return changed
