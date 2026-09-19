"""진단 스크립트 공용 로더.

``#150``(engineering_focus 게이트가 근거의 52%를 버리는 문제) 재현 스크립트
다섯 개가 함께 쓰는 경로 상수와 코퍼스 로더를 모아둔다.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[4]
RESEARCH_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
INDEX_FILE = PROJECT_ROOT / "data" / "fixtures" / "index.json"
RESPONSES_DIR = (
    PROJECT_ROOT / "data" / "work" / "c_an_generation" / "manual_prompts" / "responses"
)

AREA_GROUP_GLOB = "group*_areas.json"

# 스크래퍼가 제목 앞에 붙인 탭/카테고리 라벨. 뒤에 본문 서두까지 이어붙는다.
LABEL_PREFIX_RE = re.compile(r"^(blog|Blog|tech|Tech)\s")
# UTF-8 바이트를 latin-1로 잘못 디코드했을 때 남는 전형적 흔적
MOJIBAKE_RE = re.compile(r"[ÃÂ][\x80-\xbf]|ê°|ë|ì\x9c|í\x95")

# 담당자별 회사 슬러그 (.claude/skills/c-an-{이름}/SKILL.md 기준)
OWNERS: dict[str, tuple[str, ...]] = {
    "다은": (
        "baemin", "com2us", "gs-retail", "hancom", "imweb", "kt-cloud",
        "kurly", "line-plus", "myrealtrip", "oliveyoung", "rapportlabs",
    ),
    "지우": ("channel", "inflab", "megazone", "nhn-cloud", "toss"),
    "서현": ("ahnlab-cloudmate", "buzzvil", "kakao", "kakao-cloud", "naver", "samsung"),
    "예령": ("afinit", "gabia", "lg-ai-research", "nextree", "samsung-semiconductor", "upstage"),
    "유성": ("daangn", "nds", "sk-planet", "socar", "yeogieotdae"),
}


def load_company_areas() -> dict[str, dict]:
    """한국어 회사명 → 회사 Area dict."""
    by_name: dict[str, dict] = {}
    for path in sorted(RESEARCH_DIR.glob(AREA_GROUP_GLOB)):
        payload = json.loads(path.read_text(encoding="utf-8"))
        companies = payload if isinstance(payload, list) else payload.get("companies", [payload])
        for company in companies:
            name = company.get("company")
            if isinstance(name, str) and name:
                by_name.setdefault(name, company)
    return by_name


def load_slug_to_name() -> dict[str, str]:
    """회사 슬러그 → 한국어 회사명 (``data/fixtures/index.json`` 기준)."""
    index = json.loads(INDEX_FILE.read_text(encoding="utf-8"))
    return {c["slug"]: c["name"] for c in index["companies"]}


def areas_for_slug(slug: str, by_name: dict[str, dict], slug2name: dict[str, str]) -> list | None:
    """슬러그로 회사 Area 목록을 찾는다. Area 데이터가 없으면 ``None``.

    index.json의 회사명과 Area 카탈로그의 회사명이 정확히 일치하지 않는
    경우가 있어(``라포랩스 / 퀸`` 처럼 병기), 접두 일치까지 허용한다.
    """
    name = slug2name.get(slug, "")
    if name in by_name:
        return by_name[name].get("areas", [])
    for key, company in by_name.items():
        if name and (name in key or key.split(" / ")[0] == name):
            return company.get("areas", [])
    return None


def dedup_evidence(areas: list) -> dict[str, dict]:
    """Area들의 evidence를 ``article_id`` 기준으로 합친다 (첫 항목 유지)."""
    seen: dict[str, dict] = {}
    for area in areas:
        for ev in area.get("evidence", []):
            seen.setdefault(ev["article_id"], ev)
    return seen


def load_all_evidence() -> dict[str, dict]:
    """전체 코퍼스의 ``article_id`` → evidence."""
    seen: dict[str, dict] = {}
    for company in load_company_areas().values():
        seen.update({k: v for k, v in dedup_evidence(company.get("areas", [])).items()
                     if k not in seen})
    return seen
