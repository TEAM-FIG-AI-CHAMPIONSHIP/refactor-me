"""직무 재분류·영역 재라벨 프롬프트를 채팅 UI용으로 만든다.

기존 직무 태그(``roles``)는 ``tech_blog_company_role_census`` 의
``map_roles()`` 가 **제목+본문 전체에 대한 부분 문자열 매칭**으로 붙인
값이다. 그래서 본문에 단어가 한 번 스치면 그 직무 근거가 된다 —
``spatial``/``span``/``spark``/``spawn`` 이 ``spa`` 에 걸려 프론트엔드가
되고, ``success`` 가 ``css`` 에 걸린다. 게시된 근거 중 그 직무 신호를
실제로 가진 비율은 frontend 27%, mobile 20% 였다.

이 실험은 그 태그를 **제목 + engineering_focus** 만 보고 다시 붙인다.
화면(``EvidenceLinks``)이 근거로 보여주는 것이 제목과 링크뿐이라,
제목으로 정당화되지 않는 태그는 사용자가 검증할 방법이 없다.

한 패스에서 네 가지를 함께 받는다 — 입력 재료가 전부 같아서 나눠 돌리면
같은 데이터를 두 번 태운다.

  ① clean_title   제목 정제. 게시본 912건 중 136건은 ``title`` 에 본문
                  앞머리가 붙어 있다("blog …" 116건, "Tech …" 14건).
                  그 덩어리가 지금 화면 근거 목록에 그대로 렌더된다.
  ② roles         직무 태그. 근거가 없으면 빈 배열을 허용한다 — 억지로
                  채우면 지금 상태와 같아진다.
  ③ title_only    제목만으로 그 직무가 드러나는지. 엄격도("제목으로
                  정당화되는 근거만 쓴다")를 **나중에** 데이터를 보고
                  정하기 위한 값이다. 이걸 받아 두면 기준을 바꿀 때
                  LLM을 다시 돌리지 않는다.
  ④ area_labels   영역 라벨을 직무별로 다시 쓰거나 **드롭 판정**한다.
                  영역은 회사당 한 번만 만들어지고 직무는 그 안의 글만
                  걸러내므로, 라벨이 직무와 무관하게 따라온다 —
                  lg-ai-research 의 backend·frontend·data-ai 세 페이지가
                  같은 라벨 3개를 공유한다. 드롭 판정이 없으면 LLM이
                  "파운데이션 모델을 위한 프론트엔드" 같은 억지 라벨을
                  만들어 무관함을 그럴듯하게 가린다.

④가 영역을 드롭하면 근거 수가 다시 바뀐다. 그래서 순서가
**④ → 근거 재집계 → threshold → index.json** 이어야 한다. index를 먼저
만들면 두 번 만들게 된다.

LLM 호출 없음. 프롬프트 파일과 manifest만 만든다.

사용법:
  python3 pipeline/experiments/role_relabel/export_prompts.py
  python3 pipeline/experiments/role_relabel/export_prompts.py --company "LG AI연구원"
  python3 pipeline/experiments/role_relabel/export_prompts.py --sample 5
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

SCRIPTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS_DIR.parents[2]

AREA_DIR = REPO_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
AREA_GROUP_FILES = tuple(f"group{n}_areas.json" for n in range(1, 6))
INDEX_FILE = REPO_ROOT / "data" / "published" / "index.json"

OUT_DIR = REPO_ROOT / "data" / "work" / "role_relabel" / "manual_prompts"
PROMPT_DIR = OUT_DIR / "prompts"
MANIFEST_FILE = OUT_DIR / "prompt_manifest.json"

# index.json 에 없는 회사는 내보내지 않는다 (구름은 범위에서 빠졌다).
SKIP_COMPANIES = {"구름"}

ROLE_NAMES = {
    "backend": "서버·백엔드",
    "frontend": "웹 프론트엔드",
    "mobile": "모바일",
    "data-ai": "데이터·AI",
}

# focus 를 프롬프트에 실을 때 자르는 길이. 중간값이 143자라 대부분 온전히
# 들어간다. 자르는 이유는 한 회사 프롬프트가 채팅 UI 입력 한도를 넘지
# 않게 하기 위해서다.
FOCUS_LIMIT = 400
DESC_LIMIT = 300
KEYWORD_LIMIT = 12


INSTRUCTIONS = """\
당신은 기업 기술블로그 글을 읽고 개발 직무와 연결하는 일을 합니다.

아래 DATA 는 회사 한 곳의 기술블로그 글 목록과, 그 글들을 주제별로 묶은
영역(area) 목록입니다. 네 가지를 판정해 JSON 으로만 답하세요.

■ ① clean_title — 제목 정제

articles 의 raw_title 에는 본문 앞머리가 붙어 있는 것이 섞여 있습니다.
("blog " 나 "Tech " 로 시작하거나, 제목이 끝난 뒤 본문 첫 문장이 이어짐)
실제 글 제목만 남기세요. 이미 깨끗하면 그대로 두세요.

- 본문 문장을 제목에 남기지 마세요.
- 제목을 새로 쓰거나 요약하지 마세요. 원문에 있는 제목을 그대로 잘라내는
  일입니다.
- raw_title 이 "upstage.ai" 처럼 사이트 이름뿐이라 제목을 복원할 수 없으면
  clean_title 을 빈 문자열 "" 로 두세요.

■ ② roles — 직무 태그

그 글이 어느 직무의 근거로 쓸 만한지 고르세요. 여러 개 가능합니다.
  "backend"  서버·백엔드      "frontend" 웹 프론트엔드
  "mobile"   모바일           "data-ai"  데이터·AI

기준은 **그 글이 다루는 엔지니어링 작업이 그 직무의 일인가** 입니다.

- 글에 그 직무 기술이 한 번 언급되는 것으로는 부족합니다. 글의 주제가
  그 직무의 작업이어야 합니다.
  예) 분산 트레이싱 구축기에 "span" 이 나오는 것은 프론트엔드가 아닙니다.
  예) Spark 데이터 파이프라인 글은 프론트엔드가 아닙니다.
  예) 모델 구조·학습 방법 연구는 화면을 만드는 얘기가 없으면 프론트엔드가
      아닙니다.
- **해당 직무가 없으면 빈 배열 [] 로 두세요.** 억지로 채우지 마세요.
  네 직무 모두에 해당하는 글은 거의 없습니다.
- 채용·행사·조직문화 글처럼 엔지니어링 작업이 없으면 [] 입니다.

■ ③ title_only_roles — 제목만으로 드러나는 직무

roles 의 부분집합입니다. **정제된 제목만 보고도** 그 직무 글이라고 알 수
있는 경우만 넣으세요. 요약(engineering_focus)을 읽어야 알 수 있으면
넣지 마세요. 화면에는 제목과 링크만 나가므로, 여기 들어간 것만이
사용자가 스스로 검증할 수 있는 근거입니다.

■ ④ area_labels — 영역 라벨을 직무별로 다시 쓰기

DATA 의 areas 에 붙은 current_label 은 **회사 단위로 한 번** 쓰인 것이라 직무와
무관합니다. 각 (영역 × 직무) 조합마다, **그 직무로 태그된 글만** 보고
판정하세요.

- 그 글들이 그 직무의 작업으로 묶이면 → 그 관점의 라벨을 새로 쓰세요.
  · 한국어 명사구, 40자 이내.
  · 그 글들에 실제로 나오는 기술·시스템·도메인 용어를 쓰세요.
  · 회사 이름을 넣지 마세요.
- 그 직무 관점으로는 묶이지 않으면 → drop: true 로 두세요.
  · "파운데이션 모델을 위한 프론트엔드" 처럼 직무 이름을 억지로 붙인
    라벨을 만들지 마세요. 그런 경우가 바로 drop 입니다.
  · 드롭이 많이 나오는 것은 정상입니다. 그 직무의 실체가 그만큼이라는
    뜻입니다.
- 그 직무로 태그된 글이 0건인 영역은 아예 판정하지 마세요 (출력에서 제외).

■ 출력 형식

JSON 객체 하나만 출력하세요. 설명·머리말·코드펜스를 붙이지 마세요.

{
  "company": "<DATA 의 company 그대로>",
  "articles": [
    {
      "article_id": "<그대로>",
      "clean_title": "<정제된 제목 또는 \\"\\">",
      "roles": ["backend"],
      "title_only_roles": ["backend"]
    }
  ],
  "area_labels": [
    {
      "area_id": "<그대로>",
      "role": "frontend",
      "drop": false,
      "label": "<40자 이내 명사구>"
    },
    {
      "area_id": "<그대로>",
      "role": "backend",
      "drop": true,
      "label": ""
    }
  ]
}

articles 는 DATA 의 모든 글을 빠짐없이 포함하세요.
"""


def load_areas() -> dict[str, dict]:
    """회사명 -> 회사 객체(areas 포함)."""
    by_name: dict[str, dict] = {}
    for filename in AREA_GROUP_FILES:
        path = AREA_DIR / filename
        if not path.exists():
            continue
        doc = json.loads(path.read_text(encoding="utf-8"))
        companies = doc if isinstance(doc, list) else [doc]
        for company in companies:
            if not isinstance(company, dict):
                continue
            name = company.get("company")
            if not name or name in SKIP_COMPANIES:
                continue
            # 같은 회사가 여러 그룹 파일에 나뉘어 있으면 areas 를 합친다.
            existing = by_name.setdefault(name, {"company": name, "areas": []})
            existing["areas"].extend(company.get("areas") or [])
    return by_name


def index_company_names() -> list[str]:
    index = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    return [c["name"] for c in index["companies"]]


def build_prompt(company: dict) -> tuple[str, dict]:
    """프롬프트 본문과 manifest 행을 만든다."""
    articles: dict[str, dict] = {}
    areas_out = []

    for area in company.get("areas") or []:
        if not isinstance(area, dict):
            continue
        # 소스의 필드명은 ``area_name`` 이다 (``label`` 이 아니다 — 게시본의
        # ``domains[].label`` 이 이 값을 옮겨 담은 것이다).
        area_id = area.get("id") or ""
        member_ids = []
        for ev in area.get("evidence") or []:
            if not isinstance(ev, dict):
                continue
            aid = ev.get("article_id")
            if not aid:
                continue
            member_ids.append(aid)
            if aid not in articles:
                articles[aid] = {
                    "article_id": aid,
                    "raw_title": (ev.get("title") or "").strip(),
                    "engineering_focus": (ev.get("engineering_focus") or "").strip()[
                        :FOCUS_LIMIT
                    ],
                }
        if member_ids:
            areas_out.append(
                {
                    "area_id": area_id,
                    "current_label": area.get("area_name") or "",
                    # 영역이 어떤 주제로 묶인 것인지를 프롬프트에 함께 싣는다.
                    # 라벨만 주면 그 라벨이 왜 그렇게 붙었는지 모른 채 다시
                    # 쓰게 되고, 직무 관점으로 묶이는지 판단할 근거가 없다.
                    "description": (area.get("area_description") or "")[:DESC_LIMIT],
                    "keywords": (area.get("keywords") or [])[:KEYWORD_LIMIT],
                    "article_ids": sorted(set(member_ids)),
                }
            )

    data = {
        "company": company["company"],
        "roles": ROLE_NAMES,
        "areas": areas_out,
        "articles": [articles[k] for k in sorted(articles)],
    }

    prompt = (
        INSTRUCTIONS
        + "\n■ DATA\n\n"
        + json.dumps(data, ensure_ascii=False, indent=1)
        + "\n"
    )
    return prompt, {
        "company_name": company["company"],
        "area_ids": [a["area_id"] for a in areas_out],
        "article_ids": sorted(articles),
        "article_count": len(articles),
        "area_count": len(areas_out),
    }


def slugify(name: str) -> str:
    """파일명용. 한글 회사명이라 index.json 슬러그를 쓰지 않고 순번을 붙인다."""
    keep = [c if (c.isalnum() or c in "-_") else "_" for c in name]
    return "".join(keep).strip("_")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--company", action="append", help="회사명(한국어). 여러 번 지정 가능")
    parser.add_argument("--sample", type=int, help="앞에서 N개 회사만")
    args = parser.parse_args()

    areas_by_name = load_areas()
    wanted = index_company_names()
    if args.company:
        wanted = [n for n in wanted if n in set(args.company)]
    if args.sample:
        wanted = wanted[: args.sample]

    PROMPT_DIR.mkdir(parents=True, exist_ok=True)
    manifest = []
    missing = []

    for name in wanted:
        company = areas_by_name.get(name)
        if not company or not (company.get("areas") or []):
            missing.append(name)
            continue
        prompt, row = build_prompt(company)
        stem = slugify(name)
        prompt_path = PROMPT_DIR / f"{stem}.txt"
        prompt_path.write_text(prompt, encoding="utf-8")
        row["prompt_file"] = str(prompt_path.relative_to(REPO_ROOT))
        row["expected_response_file"] = f"responses/{stem}.json"
        row["prompt_chars"] = len(prompt)
        manifest.append(row)

    MANIFEST_FILE.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8"
    )
    (OUT_DIR / "responses").mkdir(parents=True, exist_ok=True)

    print(f"프롬프트 {len(manifest)}개 → {PROMPT_DIR.relative_to(REPO_ROOT)}")
    print(f"manifest      → {MANIFEST_FILE.relative_to(REPO_ROOT)}")
    if manifest:
        chars = [r["prompt_chars"] for r in manifest]
        arts = sum(r["article_count"] for r in manifest)
        print(f"글 {arts}건 · 프롬프트 길이 {min(chars)}~{max(chars)}자")
    if missing:
        print(f"Area 데이터 없어 건너뜀 {len(missing)}곳: {', '.join(missing)}")


if __name__ == "__main__":
    main()
