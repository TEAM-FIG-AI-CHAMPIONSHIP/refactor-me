"""C안 회사×직무 조합의 제안 생성 프롬프트를 채팅 UI용으로 만든다.

#141(회사×직무 재생성, C안)을 API 호출 없이 Grok/claude.ai 같은
채팅 UI에 직접 붙여넣는 방식으로 돌릴 때 쓴다.
export_proposal_prompts.py(#124, Area 단위)와 같은 패턴이지만 단위가
다르다 — Area(120개)가 아니라 ``data/published/index.json``의
회사×직무 선언 조합이다.

  1. 이 스크립트가 회사×직무별로 프롬프트 .txt 파일과 manifest를 만든다.
     입력 재료는 ``c_an_input.build_input_packs``(#138)가 조립하는,
     그 직무에 걸린 Area들(이름·evidence·기존 Area 단위 제안)이다.
     회사 단위로 쓰인 ``area_description`` 은 싣지 않는다 —
     ``_pack_payload`` 참고. 본문 캐시 두 곳을 합쳐서 article_id가 있으면 본문 전체를
     맥락으로 함께 싣는다(``load_content_cache`` 참고) — 없으면
     engineering_focus 요약만으로 진행한다. quote 근거는 본문이 있어도
     항상 engineering_focus 기준으로만 뽑게 한다 — 그게 실제로
     analysis_converter.py(#113)가 대조하는 대상이기 때문이다(본문
     전체는 대조 대상이 아니다).
  2. 각 프롬프트 파일을 그대로 복사해 새 대화에 붙여넣는다.
  3. 응답으로 나온 JSON을 manifest의 expected_response_file 경로 그대로
     저장한다.
  4. import_responses.py를 실행하면 응답을 형식 검증(모르는 article_id/
     domainId 인용 등)한 뒤 ``data/work/c_an_outputs/{company}/{job}.json``
     (C_AN_SCHEMA.md 형식)으로 저장한다. 근거 인용 검증(quote가 실제
     engineering_focus에 있는지)과 게시 게이트는 이 단계가 아니라
     analysis_converter.py(#113)가 run_preview.py 실행 시 맡는다.

Area 데이터가 없는 조합(``no_area_data`` 경고, 현재 group5 관련 6개사)은
건너뛴다.

사용법:
  PYTHONPATH=pipeline/src python3 pipeline/experiments/c_an_generation/export_prompts.py
  PYTHONPATH=pipeline/src python3 pipeline/experiments/c_an_generation/export_prompts.py --company "쏘카"
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS_DIR.parents[2]
sys.path.insert(0, str(REPO_ROOT / "pipeline" / "src"))

from career_compass_pipeline.c_an_input import (  # noqa: E402
    InputPack,
    build_input_packs,
    evidence_matches_role,
)

MANUAL_DIR = REPO_ROOT / "data" / "work" / "c_an_generation" / "manual_prompts"
PROMPT_DIR = MANUAL_DIR / "prompts"
MANIFEST_FILE = MANUAL_DIR / "prompt_manifest.json"

EXPERIENCE_CATALOG_PATH = REPO_ROOT / "data" / "experience.json"

CONTENT_CACHE_PATH = (
    REPO_ROOT
    / "data"
    / "work"
    / "tech_blog_company_role_census"
    / "extracted"
    / "articles.json"
)

MANUAL_CONTENT_DIR = (
    REPO_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
)
"""회사별로 손으로 채워 넣는 본문 캐시. 파일명은 회사명이고 내용은
``[{"article_id": ..., "content": ...}, ...]``. 예: 라인플러스가 이
경로로 채워졌었는데, 실제로는 UTF-8이 Latin-1로 잘못 디코딩된
mojibake였다 — 그래서 ``load_content_cache``가 이런 파일은 자동으로
걸러낸다."""

_HANGUL_RE = re.compile(r"[가-힣]")
_MOJIBAKE_CHARS = set("ìíîïðñòóôõöùúûüýþÿãäåæçèéêëÃ")


def _looks_corrupted(text: str) -> bool:
    """UTF-8 본문이 Latin-1로 잘못 디코딩된 mojibake처럼 보이는지 확인한다.

    한글 음절이 거의 없고 라틴 확장 문자(예: ``ì``, ``ê``)가 많으면
    깨진 것으로 본다. 앞쪽 500자만 본다 — 전체를 볼 필요는 없다.
    """
    sample = text[:500]
    hangul = len(_HANGUL_RE.findall(sample))
    mojibake = sum(1 for c in sample if c in _MOJIBAKE_CHARS)
    return mojibake > 20 and hangul < 5

OUTPUT_FORMAT_SPEC = (
    '{"company": {"slug": "...", "name": "..."}, '
    '"job": {"slug": "...", "name": "..."}, '
    '"suggestions": {'
    '"new": [{"title": "...", "body": "...", "steps": ["...", "..."], '
    '"domainId": "...", "coversItemIds": ["...", "..."], '
    '"evidence": [{"article_id": "...", "quote": "..."}]}, ...], '
    '"deepen": [{"from": "...", "to": "...", "body": "...", '
    '"steps": ["...", "..."], "domainId": "...", '
    '"fromItemIds": ["...", "..."], '
    '"evidence": [{"article_id": "...", "quote": "..."}]}, ...]'
    '}}'
)

SYSTEM_PROMPT = """
당신은 개발자 취업준비생을 위한 커리어 코치입니다. 어떤 회사가 특정
직무(백엔드/프론트엔드/모바일/데이터·AI 등)와 관련해 기술블로그에서
반복해서 다뤄온 엔지니어링 영역(Area) 여러 개를 받아서, 이 회사·이
직무를 준비하는 지원자가 실제로 해볼 만한 "프로젝트 방향"을
제안합니다.

두 종류를 제안하세요:

1. 직접 풀어 볼 문제 (new) — 2~6개
   이 회사가 겪은 문제나 쓴 기법에서 아이디어를 가져오되, 회사가
   이미 한 일을 그대로 베끼는 게 아니라 지원자가 포트폴리오로 새로
   만들어볼 수 있는 프로젝트를 제안하세요.

2. 따라 해 볼 사례 (deepen) — 3~6개
   회사가 실제로 한 일을 더 깊이 이해하거나, 재현하거나, 확장해보는
   학습/실습 방향을 제안하세요. "무엇을 해봤다면"(from) → "그 다음
   어디까지"(to) 구조로, 두 필드 모두 채우세요 — from/to 없이 title만
   쓰지 마세요.

각 제안에 반드시 포함해야 하는 필드:

- steps: 체크박스로 쓸 수 있는 "할 일" 문장만 담으세요 (문장 1개 이상).
  "…가 핵심입니다" 같은 조언·설명은 steps에 넣지 마세요 — 그건 body에
  쓰세요.
- domainId: 아래 DATA의 areas 중 이 제안이 속한 Area의 "id"를 그대로
  쓰세요. DATA에 없는 id를 새로 만들지 마세요.
- evidence: {article_id, quote} 배열, 최소 1개. article_id는 그
  Area의 evidence 목록에 있는 것만 쓰세요. article에 content(본문
  전체)가 실려 있으면 내용 파악·steps 작성에는 자유롭게 쓰되,
  quote는 반드시 그 article의 engineering_focus 필드에 실제로 있는
  구절만 그대로 옮기세요 — content에만 있고 engineering_focus에는
  없는 구절은 코드 대조에서 걸러집니다. 지어내거나 요약하지 마세요.
  나중에 코드로 대조해서 없으면 그 제안이 통째로 버려집니다.
- coversItemIds(신규)/fromItemIds(심화): 이 제안을 시작하려면 **있어야
  하는 경험 항목**을 DATA의 experience_items에서 골라 id로 적으세요.
  화면은 사용자가 고른 경험과 이 목록을 대조해, 모자란 항목이 0개면
  "이미 한 것", 1개면 "다음 단계", 2개 이상이면 "아직 빈 곳" 칸에
  제안을 넣습니다. 그래서 다음 세 가지를 지켜야 합니다.
  · **요구하는 것을 빠짐없이** 적으세요. 일부만 적으면 그 일부만 가진
    사람에게 "이미 다 해본 것"으로 표시됩니다. "겹칠 것 같은 항목"이
    아니라 "이게 없으면 시작할 수 없는 항목"입니다.
  · 개수는 **신규 2~3개, 심화 1~2개**입니다. 신규는 "이걸 만들려면
    필요한 것" 이라 여러 개가 모이지만, 심화의 from은 보통 결과물
    하나를 가리켜서 전제를 억지로 늘리면 from 문장과 어긋납니다.
    4개 이상은 어느 쪽이든 쓰지 마세요 — 거의 모든 사용자에게
    "아직 빈 곳"이 되어 세 칸이 나뉘지 않습니다.
  · **DATA의 experience_items에 있는 id만** 쓰세요. 목록에 없는 id를
    지어내면 코드 대조에서 지워집니다. 이 목록은 이미 이 직무 기준으로
    걸러져 있습니다 — 사용자가 이 화면에서 고를 수 있는 항목 전부입니다.
  빈 배열로 두지 마세요. 정말 아무 항목도 필요 없는 제안이라면, 그건
  이 화면에서 "아직 빈 곳"으로만 보이므로 제안을 다시 생각하세요.

규칙 — 공통:

1. 제목만 읽고 **무엇을 만드는지 그려져야** 합니다. "…도구",
   "…시스템", "…플랫폼" 같은 빈 명사로 끝내지 마세요.
2. steps는 순서가 있는 단계가 아니라 카드에 딸린 **구현 목표 목록**입니다.
   사용자는 카드를 통째로 담고, 담은 카드의 steps는 한 줄씩 체크리스트
   (`- [ ]`)로 내보내집니다. 그래서 각 줄은 **혼자 읽어도 뜻이 통해야**
   합니다 — "그 정책을", "해당 액션은", "자동화 이후에도"처럼 앞줄에 기대는
   표현을 쓰지 마세요. 한 카드 안에서 문구가 겹쳐도 안 됩니다.
3. steps에는 **할 일**만 담으세요. 조언·설명은 body에 쓰세요.
4. 하한을 채우려고 **억지로 만들지 마세요.** 안 나오면 적게 내세요 —
   게시되지 않는 편이 억지 제안보다 낫습니다. 판단 기준은 근거입니다.
   · 제안 하나는 **자기 근거 글을 가져야** 합니다. 같은 글을 서로 다른
     제안 셋 이상의 근거로 쓰고 있다면, 그건 근거가 넉넉한 게 아니라
     제안이 서로 겹치는 것입니다.
   · 그래서 **제안 수는 DATA 에 실린 글 수를 크게 넘을 수 없습니다.**
     글이 2편인데 아홉 개를 내는 일은 없어야 합니다.
   · 하한(신규 2개·심화 3개)에 못 미쳐도 **그대로 내세요.** 개수를
     맞추려고 덧붙이지 마세요 — 그 조합은 게시되지 않는 게 맞습니다.
5. 한 페이지에서 new와 deepen이 **같은 결과물**을 가리키지 마세요.
6. DATA의 area_name은 이 직무 관점으로 쓴 **영역 라벨**이고, 화면에는
   이 이름이 칩으로 나갑니다. 라벨에 도구·라이브러리 이름이 들어가지
   않는 것과 같은 이유로, **도구·라이브러리를 써 보는 것 자체를
   결과물로 삼지 마세요.** 도구는 문제를 푸는 수단으로만 등장합니다.
   · "Redis를 써 보기" → 안 씁니다
   · "…대기열을 Redis로 다시 짜기" → 씁니다
   제안은 그 라벨이 품는 범위 안에 있어야 합니다 — 라벨을 읽고 기대한
   것과 제안이 어긋나면, domainId를 맞는 영역으로 바꾸세요.
7. evidence는 **domainId로 고른 그 영역의 글**에서만 가져오세요.
   화면에서 라벨 옆 숫자는 그 영역에 담긴 글을 세는 숫자라, 라벨과
   상관없는 글을 근거로 끌어오면 숫자가 라벨이 말하는 것을 세지 않게
   됩니다. 다른 영역의 글을 쓰고 싶으면 그 영역을 domainId로 삼으세요.
   DATA에 실린 글은 이미 이 직무 기준으로 걸러져 있습니다 — 거기 없는
   글은 이 페이지에 안 나가므로 인용해도 버려집니다.

규칙 — 직접 풀어 볼 문제 (new):

8. 회사가 부딪힌 **문제**에서 출발하세요.
9. **어느 줄부터 시작해도 노트북 하나로 시작할 수 있어야** 합니다.
   운영 중인 서비스·실제 사용자·회사 내부 시스템이 먼저 있어야
   한다면 쓰지 마세요. **어렵게 쓰는 것은 괜찮습니다 — 오히려 그래야
   합니다.** 걸러야 할 것은 어려움이 아니라 전제가 틀린 것입니다.
   · 10만 행을 브라우저에서 거르기(가짜 데이터로 됨) → 씁니다
   · SDK를 설계해 배포하기(빈 저장소로 됨) → 씁니다
   · 서비스를 멈추지 않고 교체하기(운영 중 서비스가 필요) → 안 씁니다
10. 그 회사 밖에서는 안 쓰는 **업계 전용 표준**은 제안하지 마세요.

규칙 — 따라 해 볼 사례 (deepen):

11. from은 회사 글이 아니라 **취업 준비자가 흔히 만들어 봤을 것**에서
    출발하세요.
12. **to에만** 그 회사가 실제로 쓴 방법이 들어갑니다.
13. to는 **할 일을 직접** 말하세요. "…로 넓혀 보기", "…까지
    고민해 보기" 같은 상투적 꼬리를 붙이지 마세요.

규칙 — 카드 제목 칸 문구 (title · from · to):

화면은 카드마다 title(신규) 또는 from → to(심화)를 크게 보여 주고, steps는
접어 둡니다. 읽는 사람은 그 직무를 준비하는 취업 준비자입니다. **과제는
어려워도 되고, 말은 읽혀야 합니다.**

14. 끝맺음을 맞추세요.
    · title은 할 일로 끝냅니다 — "…만들기", "…하기", "…줄이기".
      명사로 끝내지 마세요: "…검색하는 MCP 서버" → "…검색하는 MCP 서버 만들기"
    · from은 "~봤다면": "…RAG 챗봇을 만들어 봤다면", "…추적해 봤다면"
    · to는 "~하기": "…두 방식의 정확도를 비교하기"
    · steps는 "~한다"로 씁니다. 화면 칸 어디에도 끝 마침표를 찍지 마세요.
15. to는 쉼표 하나로 끊은 **두 덩어리까지** 씁니다 — "A하고, B해 C하기".
    셋째 동작이 필요하면 steps에 맡기세요. 끝 덩어리에는 무엇을 확인하거나
    재는지(비교하기 · 측정하기 · 확인하기)를 남기세요.
16. 제목 칸에는 **무엇을 만들고 무엇을 확인하는지**만 쓰고, 세부 방법은
    steps에 쓰세요. 카드의 핵심이 되는 회사의 방법(규칙 12)은 남기되, steps에
    적은 부가 도구 이름 · 설정 · 지표 이름 · 세부 값은 제목 칸에 되풀이하지
    마세요.
    · "CPU limit을 0.1코어와 1코어로 나눠 부하 테스트를 돌리고
      container_cpu_cfs_throttled_periods_total 값으로 스로틀링 비율을 실측해, …"
      → "CPU limit을 0.1코어와 1코어로 나눠 스로틀링 비율을 실측하고, …"
      (부하 테스트와 지표 이름은 steps에)
    단, **steps에 없는 사실**(숫자 · 조건)은 제목 칸에 남기세요. 거기서 빼면
    화면에서 사라집니다.
17. 제목 칸에 괄호를 쓰지 마세요. snake_case 이름(`slave_net_timeout`)은
    steps에 두고 제목 칸에는 그 뜻으로 쓰세요("레플리카 네트워크 타임아웃").
    조사는 이름에 붙여 씁니다("Storybook으로", "npm에").

규칙 — 그 밖에:

- "다른 회사에도 그대로 적용되는 일반론"은 금지합니다. 예를 들어
  "확장성을 고려하세요", "테스트 커버리지를 높이세요" 같은 뻔한
  제안은 쓰지 마세요. body와 steps에는 DATA에 등장하는 구체적인
  기술/시스템/도메인 용어가 최소 하나는 들어가야 합니다.
- DATA에 이미 area의 existing_proposals(이전 단계에서 만든 Area 단위
  제안)가 있으면, 그것을 그대로 베끼지 말고 이 회사·이 직무에 맞게 다듬는
  재료로 쓰세요. steps가 없으니 새로 뽑아야 합니다.
- title/from/to/body는 한국어로 간결하게 쓰세요. 짧게 하려고 말을 가볍게
  바꾸지는 마세요("측정하기"를 "재기"로, "대형"을 "큰"으로 바꾸지 않습니다).
"""


def save_json(path: Path, data: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def safe_filename(company_slug: str, job_slug: str) -> str:
    return f"{company_slug}__{job_slug}.txt"


def load_content_cache() -> dict[str, str]:
    """본문 캐시 두 곳을 합쳐 article_id → 본문 전체(``content``)를 돌려준다.

    1. ``tech_blog_company_role_census`` 실험이 수집해 둔 자동 크롤링 캐시
       (``CONTENT_CACHE_PATH``) — 우선순위가 높다.
    2. ``manual_content/{company}.json`` — 자동 크롤링이 실패한 회사를
       손으로 채워 넣은 보충 캐시 (``MANUAL_CONTENT_DIR``). 1번에 이미
       있는 article_id는 건드리지 않는다.

    둘 다 gitignored 산출물이라 없을 수도 있다 — 그때는 있는 것만으로
    합치고, 아예 없으면 빈 dict를 돌려준다(호출부는 engineering_focus
    요약만으로 프롬프트를 만든다).

    ``_looks_corrupted``로 깨진(mojibake) 본문은 자동으로 걸러낸다 —
    라인플러스가 이렇게 걸러진 실제 사례다.
    """
    content_by_id: dict[str, str] = {}
    skipped_corrupted = 0

    if CONTENT_CACHE_PATH.exists():
        articles = json.loads(CONTENT_CACHE_PATH.read_text(encoding="utf-8"))
        for a in articles:
            content = a.get("content")
            article_id = a.get("article_id")
            if not content or not article_id:
                continue
            if _looks_corrupted(content):
                skipped_corrupted += 1
                continue
            content_by_id[article_id] = content

    if MANUAL_CONTENT_DIR.exists():
        for path in sorted(MANUAL_CONTENT_DIR.glob("*.json")):
            items = json.loads(path.read_text(encoding="utf-8"))
            for item in items:
                content = item.get("content")
                article_id = item.get("article_id")
                if not content or not article_id or article_id in content_by_id:
                    continue
                if _looks_corrupted(content):
                    skipped_corrupted += 1
                    continue
                content_by_id[article_id] = content

    if skipped_corrupted:
        print(f"(본문 깨짐(mojibake) 감지로 건너뜀: {skipped_corrupted}건)")

    return content_by_id


def load_experience_items(job_slug: str) -> list[dict]:
    """그 직무를 준비하는 사람이 **실제로 고를 수 있는** 경험 항목만 추린다.

    경험 입력 화면은 카탈로그 그룹을 ``appliesTo`` 로 걸러 보여준다
    (``personalize.ts::visibleGroups``). 그래서 backend 조합의 제안이
    frontend 전용 항목을 인용하면, 그 사용자에게는 그 항목을 고를 화면
    자체가 없어 제안이 영영 ``아직 빈 곳`` 에 남는다. 프롬프트에 싣는
    목록을 직무로 좁혀서 애초에 그런 인용이 안 나오게 한다.
    """
    catalog = json.loads(EXPERIENCE_CATALOG_PATH.read_text(encoding="utf-8"))
    items = []
    for group in catalog.get("groups", []):
        applies_to = group.get("appliesTo")
        if applies_to and job_slug not in applies_to:
            continue
        for item in group.get("items", []):
            items.append(
                {
                    "id": item.get("id", ""),
                    "label": item.get("label", ""),
                    "description": item.get("description", ""),
                }
            )
    return items


def _usable_proposals(proposals: object, article_ids: set[str]) -> dict | None:
    """이전 단계 Area 단위 제안 중 **이 직무에서 실제로 인용할 수 있는 것**만 남긴다.

    ``proposals`` 의 근거는 Area 가 회사 단위였을 때 붙은 것이라, 직무
    필터(``evidence_matches_role``)로 빠진 글을 가리키는 경우가 많다.
    79조합 전수에서 인용의 절반 가까이가 그런 상태였고, 프롬프트 분량의
    17.5% 가 "읽어도 인용할 수 없는 재료" 였다. 규칙 7 은 그 영역의 글만
    인용하라고 하므로, 애초에 인용 못 하는 제안은 싣지 않는다.

    출력 쪽 이름과 맞추려고 ``deep_dive`` 를 ``deepen`` 으로 바꾼다 —
    같은 프롬프트 안에서 심화를 두 이름으로 부르지 않게 한다.
    """
    if not isinstance(proposals, dict):
        return None

    kept: dict[str, list] = {}
    for src_key, out_key in (("new", "new"), ("deep_dive", "deepen")):
        items = []
        for item in proposals.get(src_key) or []:
            usable = [
                ev
                for ev in (item.get("evidence") or [])
                if ev.get("article_id") in article_ids
            ]
            if not usable:
                continue
            items.append({**item, "evidence": usable})
        if items:
            kept[out_key] = items

    return kept or None


def _pack_payload(pack: InputPack, content_by_id: dict[str, str]) -> dict:
    """프롬프트 DATA 섹션에 넣을 회사×직무 재료(Area 목록).

    Area 안의 개별 evidence 도 ``pack["job_slug"]`` 로 한 번 더 거릅니다.
    ``build_evidence_catalog`` 과 같은 기준이라, 프롬프트에 실린 글만
    게시 ``evidence[]`` 에 남습니다.

    ``area_description`` 은 싣지 않습니다. 재분류(role_relabel ④)가
    라벨만 직무별로 다시 썼고 설명은 회사 단위 한 벌로 남아서, 79조합
    중 55개(53%) 영역이 **직무별 라벨과 그 라벨을 부정하는 설명**을
    함께 받고 있었습니다(예: 라벨 "Text2SQL·RAG·OCR 등 LLM 기능 구축"
    ↔ 설명 "백엔드 실무 트러블슈팅을 다룬다"). 설명의 절반 이상에는
    규칙 6 이 라벨에서 지운 도구·제품 이름이 그대로 남아 있었습니다.
    같은 프롬프트의 ``engineering_focus`` 총량이 설명의 7.5배라 재료는
    그쪽으로 충분합니다.

    ``area_name`` 은 재분류(role_relabel ④)가 이 직무 관점으로 다시 쓴
    ``labels_by_role[job]`` 을 먼저 씁니다 — ``build_domains`` 과 같은
    기준이라, 화면에 나가는 칩과 프롬프트가 같은 라벨을 봅니다(규칙
    6·7 이 이 라벨을 가리킵니다). 아직 재분류를 안 거친 영역은 회사
    단위 ``area_name`` 으로 떨어집니다.
    """
    areas = []
    job_slug = pack["job_slug"]
    for area in pack["areas"]:
        evidence = []
        for ev in area.get("evidence") or []:
            if not evidence_matches_role(ev, job_slug):
                continue
            entry = {
                "article_id": ev.get("article_id", ""),
                "title": ev.get("title", ""),
                "engineering_focus": ev.get("engineering_focus", ""),
            }
            content = content_by_id.get(ev.get("article_id", ""))
            if content:
                entry["content"] = content
            evidence.append(entry)
        if not evidence:
            continue
        label = (area.get("labels_by_role") or {}).get(job_slug) or area.get(
            "area_name", ""
        )
        areas.append(
            {
                "id": area.get("id", ""),
                "area_name": label,
                "evidence": evidence,
                "existing_proposals": _usable_proposals(
                    area.get("proposals"), {e["article_id"] for e in evidence}
                ),
            }
        )
    return {
        "company": {"slug": pack["company_slug"], "name": pack["company_name"]},
        "job": {"slug": pack["job_slug"], "name": pack["job_name"]},
        "areas": areas,
        "experience_items": load_experience_items(job_slug),
    }


def build_prompt_text(pack: InputPack, content_by_id: dict[str, str]) -> str:
    payload = _pack_payload(pack, content_by_id)

    header_lines = [
        (
            "아래는 한 회사·한 직무에 걸린 엔지니어링 영역(Area) 여러 "
            "개입니다."
        ),
        f"회사: {pack['company_name']}",
        f"직무: {pack['job_name']}",
        "",
        "다음 SYSTEM 규칙에 따라 프로젝트 방향 제안을 작성하세요.",
        "",
        "출력은 다른 설명 없이 JSON 객체 하나만, 코드블록(```) 없이 "
        "다음 형식 그대로 출력하세요:",
        OUTPUT_FORMAT_SPEC,
        "",
        "company/job은 DATA의 company/job 값을 그대로 돌려주세요.",
        "",
        "=== SYSTEM ===",
        SYSTEM_PROMPT.strip(),
        "",
        "=== DATA ===",
        json.dumps(payload, ensure_ascii=False, indent=2),
    ]

    return "\n".join(header_lines)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="회사×직무별 C안 제안 생성 프롬프트를 채팅 UI용으로 만든다"
    )
    parser.add_argument(
        "--company",
        action="append",
        default=None,
        help="이 회사(한국어명)만 대상으로 (반복 지정 가능, 기본: 전부)",
    )
    args = parser.parse_args()

    company_allowlist = set(args.company) if args.company else None

    report = build_input_packs(REPO_ROOT)
    content_by_id = load_content_cache()
    print("packs:", report["stats"]["packs"])
    print("no_area_data:", report["stats"]["no_area_data"])
    print(
        "본문 캐시:",
        f"{len(content_by_id)}건 (census + manual_content 병합, 없으면 engineering_focus만 사용)",
    )

    PROMPT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    skipped_empty = 0
    articles_with_content = 0
    articles_total = 0

    for pack in report["packs"]:
        if company_allowlist and pack["company_name"] not in company_allowlist:
            continue

        if not pack["areas"]:
            skipped_empty += 1
            continue

        filename = safe_filename(pack["company_slug"], pack["job_slug"])
        file_path = PROMPT_DIR / filename
        file_path.write_text(build_prompt_text(pack, content_by_id), encoding="utf-8")

        article_ids = sorted(
            {
                ev.get("article_id", "")
                for a in pack["areas"]
                for ev in (a.get("evidence") or [])
                if ev.get("article_id")
            }
        )
        articles_total += len(article_ids)
        articles_with_content += sum(1 for aid in article_ids if aid in content_by_id)

        payload = _pack_payload(pack, content_by_id)
        manifest.append(
            {
                "company_slug": pack["company_slug"],
                "company_name": pack["company_name"],
                "job_slug": pack["job_slug"],
                "job_name": pack["job_name"],
                "area_ids": [a.get("id", "") for a in pack["areas"]],
                "article_ids": article_ids,
                # 규칙 7(근거는 domainId 로 고른 그 영역의 글에서만)을
                # import_responses.py 가 코드로 확인할 수 있게 영역별로도 싣는다.
                "area_article_ids": {
                    a["id"]: [e["article_id"] for e in a["evidence"]]
                    for a in payload["areas"]
                },
                "experience_item_ids": [i["id"] for i in payload["experience_items"]],
                "prompt_file": str(file_path.relative_to(REPO_ROOT)),
                "expected_response_file": f"responses/{filename.replace('.txt', '.json')}",
            }
        )

    save_json(MANIFEST_FILE, manifest)

    print("=" * 60)
    print("C안 제안 생성 프롬프트 생성 완료")
    print("=" * 60)
    print("프롬프트 수:", len(manifest))
    print("Area 데이터 없어 건너뜀:", skipped_empty)
    print(
        f"본문 있는 article: {articles_with_content}/{articles_total} "
        f"(나머지는 engineering_focus 요약만)"
    )
    print("저장 위치:", PROMPT_DIR)
    print("매니페스트:", MANIFEST_FILE)
    print()
    print(
        "각 프롬프트를 채팅 UI에 붙여넣고, 응답 JSON을 manifest의 "
        "expected_response_file 경로 그대로 저장한 뒤 "
        "import_responses.py를 실행하세요."
    )


if __name__ == "__main__":
    main()
