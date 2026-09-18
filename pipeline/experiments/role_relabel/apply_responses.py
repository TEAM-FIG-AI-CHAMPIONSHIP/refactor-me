"""검증된 재분류 결과를 Area 카탈로그에 반영한다.

``import_responses.py`` 가 검증해 ``data/work/role_relabel/outputs/`` 에
넣어 둔 회사별 판정을 ``data/research/tech_blog_engineering_focus_29/
group*_areas.json`` 에 적용한다. 여기서부터는 **git 추적 대상 파일을
고치므로** 기본 동작은 미리보기다. 실제로 쓰려면 ``--apply`` 를 준다.

반영하는 것 (판정 네 가지와 1:1):

  ① clean_title       → ``evidence[].title``
                        빈 문자열이면 제목을 복원하지 못한 경우이므로
                        원래 값을 그대로 둔다.
  ② roles             → ``evidence[].roles`` (통째로 교체)
                        기존 값은 제목+본문 부분 문자열 매칭이 붙인
                        것이라 덮어쓰는 게 목적이다.
  ③ title_only_roles  → ``evidence[].title_only_roles`` (새 필드)
                        엄격도를 나중에 바꿀 때 LLM을 다시 돌리지 않기
                        위해 받아 둔 값이다. 지금은 아무도 안 읽는다.
  ④ area_labels       → ``area.labels_by_role`` / ``area.dropped_roles``
                        그리고 ``area.roles`` 를 살아남은 직무로 좁힌다.

``area.roles`` 만으로 드롭을 표현할 수 없어서 ``dropped_roles`` 를 따로
둔다 — ``_areas_for_job`` 은 ``roles`` 가 **비어 있으면 게이트 없음**으로
읽기 때문에, 네 직무가 전부 드롭된 영역을 ``roles: []`` 로 적으면 오히려
모든 직무에 열린다.

``proposals`` 는 건드리지 않는다. 제안 재생성은 다음 단계이고, 이 단계는
재료(제목·직무·라벨)만 고친다.

사용법:
  python3 pipeline/experiments/role_relabel/apply_responses.py           # 미리보기
  python3 pipeline/experiments/role_relabel/apply_responses.py --apply   # 실제 반영
  python3 pipeline/experiments/role_relabel/apply_responses.py --company "LG AI연구원"
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS_DIR.parents[2]

AREA_DIR = REPO_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
AREA_GROUP_FILES = tuple(f"group{n}_areas.json" for n in range(1, 6))
RESULT_DIR = REPO_ROOT / "data" / "work" / "role_relabel" / "outputs"

ROLES = ("backend", "frontend", "mobile", "data-ai")


def load_results(only: set[str] | None) -> dict[str, dict]:
    """회사명 -> 검증된 판정 결과."""
    if not RESULT_DIR.exists():
        return {}
    out: dict[str, dict] = {}
    for path in sorted(RESULT_DIR.glob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        name = doc.get("company")
        if not name:
            continue
        if only and name not in only:
            continue
        out[name] = doc
    return out


def apply_company(company: dict, result: dict) -> dict[str, int]:
    """회사 하나에 판정을 반영하고, 무엇이 바뀌었는지 센다."""
    stats = {
        "title": 0,
        "roles": 0,
        "title_only": 0,
        "label": 0,
        "drop": 0,
    }

    by_article = {
        a["article_id"]: a for a in result.get("articles") or [] if a.get("article_id")
    }

    # ①②③ — evidence 단위
    for area in company.get("areas") or []:
        for ev in area.get("evidence") or []:
            judged = by_article.get(ev.get("article_id"))
            if judged is None:
                continue

            clean = (judged.get("clean_title") or "").strip()
            if clean and clean != ev.get("title"):
                ev["title"] = clean
                stats["title"] += 1

            new_roles = sorted(judged.get("roles") or [])
            if new_roles != sorted(ev.get("roles") or []):
                ev["roles"] = new_roles
                stats["roles"] += 1
            else:
                ev["roles"] = new_roles

            title_only = sorted(judged.get("title_only_roles") or [])
            if title_only != (ev.get("title_only_roles") or []):
                stats["title_only"] += 1
            ev["title_only_roles"] = title_only

    # ④ — area 단위
    labels_by_area: dict[str, dict[str, str]] = {}
    drops_by_area: dict[str, set[str]] = {}
    for item in result.get("area_labels") or []:
        area_id = item.get("area_id")
        role = item.get("role")
        if not area_id or role not in ROLES:
            continue
        if item.get("drop") is True:
            drops_by_area.setdefault(area_id, set()).add(role)
        else:
            labels_by_area.setdefault(area_id, {})[role] = item.get("label") or ""

    for area in company.get("areas") or []:
        area_id = area.get("id")
        labels = labels_by_area.get(area_id) or {}
        dropped = drops_by_area.get(area_id) or set()
        if not labels and not dropped:
            # 그 영역은 어느 직무로도 판정되지 않았다 — 태그된 글이 0건인
            # 경우다. evidence 게이트가 알아서 걸러내므로 손대지 않는다.
            continue

        if labels:
            area["labels_by_role"] = {r: labels[r] for r in ROLES if r in labels}
            stats["label"] += len(labels)
        if dropped:
            area["dropped_roles"] = sorted(dropped)
            stats["drop"] += len(dropped)

        # 살아남은 직무로 좁힌다. 판정된 직무가 하나도 안 남으면 빈
        # 배열이 되는데, 그건 "게이트 없음"으로 읽히므로 dropped_roles 가
        # 대신 막는다.
        area["roles"] = sorted(labels)

    return stats


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--apply",
        action="store_true",
        help="실제로 파일에 쓴다. 없으면 무엇이 바뀔지만 출력한다.",
    )
    parser.add_argument(
        "--company",
        action="append",
        default=[],
        help="이 회사만 반영한다 (한국어 회사명, 반복 지정 가능).",
    )
    args = parser.parse_args()

    results = load_results(set(args.company) or None)
    if not results:
        print("반영할 결과가 없습니다. import_responses.py 를 먼저 실행하세요.")
        print(f"  찾은 위치: {RESULT_DIR}")
        return 1

    total: dict[str, int] = {"title": 0, "roles": 0, "title_only": 0, "label": 0, "drop": 0}
    touched_files = 0
    seen: set[str] = set()

    for filename in AREA_GROUP_FILES:
        path = AREA_DIR / filename
        if not path.exists():
            continue
        companies: list[dict[str, Any]] = json.loads(path.read_text(encoding="utf-8"))

        changed = False
        for company in companies:
            name = company.get("company")
            result = results.get(name)
            if result is None:
                continue
            seen.add(name)
            stats = apply_company(company, result)
            if any(stats.values()):
                changed = True
            for k, v in stats.items():
                total[k] += v
            print(
                f"  {name:20s} 제목 {stats['title']:3d} · 직무 {stats['roles']:3d} · "
                f"라벨 {stats['label']:2d} · 드롭 {stats['drop']:2d}"
            )

        if changed:
            touched_files += 1
            if args.apply:
                path.write_text(
                    json.dumps(companies, ensure_ascii=False, indent=2) + "\n",
                    encoding="utf-8",
                )

    missing = sorted(set(results) - seen)
    if missing:
        print(f"\n[경고] Area 카탈로그에서 못 찾은 회사: {missing}")

    print(
        f"\n합계 — 제목 {total['title']} · 직무 태그 {total['roles']} · "
        f"제목만 판정 {total['title_only']} · 라벨 {total['label']} · 드롭 {total['drop']}"
    )
    if args.apply:
        print(f"파일 {touched_files}개에 반영했습니다.")
    else:
        print(f"미리보기입니다. 실제로 쓰려면 --apply 를 주세요 (파일 {touched_files}개 대상).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
