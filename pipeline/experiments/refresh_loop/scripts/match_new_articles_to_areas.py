"""④ 새 글을 기존 영역에 붙인다 (#274 B).

`match_articles_to_areas.py`(옛 areas_v1 실험)는 `group5_areas.json`을
읽지도 쓰지도 않아서 그대로 못 쓴다(meteorqz6 리뷰, #274). 그래서 이
스크립트는 그 파일의 **임베딩·배정 로직만** 가져오고, 입출력은
`group5_areas.json`에 맞춰 새로 짰다.

같은 기준(9월과 동일, 재계산 안 함, #274 B 코멘트):
  - 모델: intfloat/multilingual-e5-small (embed_v4.py)
  - 글 임베딩: "passage: "+제목 0.3 + "passage: "+engineering_focus 0.7,
    정규화(embed_v4.py:create_article_embedding)
  - 영역 임베딩: "query: "+영역명+". "+영역설명 (build_areas_per_company.py)
  - 배정: 가장 비슷한 영역과의 유사도 >= ASSIGN_THRESHOLD(0.86) AND
    1·2위 유사도 차(margin) >= MARGIN_THRESHOLD(0.0032)
    (build_areas_per_company.py:match_articles_to_areas)

입력: ③ 결과({loop_dir}/summaries.json) 중 `engineering.status == "ok"`
인 것만. 비기술 글은 여기 안 들어온다.

출력: `group5_areas.json`을 제자리에서 고친다(새 evidence 추가) +
`affected.json`({loop_dir}/)에 영향받은 회사×직무를 적는다.

새 evidence 필드 7개(기존 evidence와 동일 — ehlung 확인, #274):
  article_id · title · url · similarity · roles · engineering_focus · title_only_roles([])

roles = (영역 roles - dropped_roles) ∩ 그 영역 기존 근거가 받은 직무(#274 C 리뷰).
영역 `roles` 는 9월 재라벨 전의 키워드 판정이라 부풀려져 있다 — kt-cloud-03(데이터센터
전력·냉각)은 영역 roles 가 backend · data-ai · frontend 인데, 재라벨이 근거 32건 모두에
직무를 주지 않아 어느 화면에도 나오지 않던 영역이다. 영역 roles 를 그대로 물려주면 새 글
몇 건으로 그 영역이 화면에 되살아난다. 재라벨이 그 영역에 준 직무만 물려주면, 직무를 못
받은 새 글은 영역 파일에는 남되 어느 조합에도 들어가지 않는다(no_role).

1 · 2위 차(margin)가 MARGIN_THRESHOLD 보다 작아도, 두 영역이 물려줄 직무가 같으면 1위에
붙인다(assigned_same_roles, #274 A). 차이 기준은 9월에 영역을 처음 만들 때 애매한 글을
거르려던 것이라, 이미 있는 영역에 붙일 때 그대로 쓰면 두 영역에 다 잘 맞는 글이 빠진다 —
kt cloud MCP · 보일러플레이트 글(유사도 0.88)이 그랬다. 두 영역이 같은 화면으로 이어지면
어느 쪽에 붙든 사용자가 보는 것이 같다. 직무가 갈리면 지금처럼 붙이지 않는다 — 배민
React.lazy(프론트 글)는 1위가 AI·LLM 영역(data-ai)이라 붙이면 틀린 화면에 나온다.

못 붙인 글은 `data/research/refresh_loop/unassigned_pool.json` 대기 목록에 회사별로 남긴다(#274 A).
이 루프는 9월 영역에 붙이기만 하고 새 영역을 만들지 않는다. 못 붙은 글은 ⑧ 장부에 본 글로
적혀 다음 수집에 다시 오지 않으니, 나중에 비슷한 글이 쌓이면 새 영역을 제안할 재료를 여기 모은다.
원문은 싣지 않는다(제목 · 링크 · 요약 · 가장 가까운 영역 두 개 · 못 붙은 이유). 나중에 붙으면 뺀다.
`--pool-only` 는 영역 파일 · affected.json · 단계 기록을 건드리지 않고 대기 목록만 채운다(지난 실행분 채우기).

steps.json(run_refresh_loop.py)의 ④ 칸이 부르는 명령이다.

사용법(직접 돌릴 때):
  python pipeline/experiments/refresh_loop/scripts/match_new_articles_to_areas.py \
      --loop-dir data/research/refresh_loop/dev --company "kt cloud" --areas-file group5_areas.json
"""

from __future__ import annotations

import argparse
import html
import json
import os
from pathlib import Path

import numpy as np
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity

PROJECT_ROOT = Path(__file__).resolve().parents[4]
EVIDENCE_DIR = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"

POOL_FILE = PROJECT_ROOT / "data" / "research" / "refresh_loop" / "unassigned_pool.json"
MODEL_NAME = "intfloat/multilingual-e5-small"
ASSIGN_THRESHOLD = 0.86
MARGIN_THRESHOLD = 0.0032
TITLE_WEIGHT = 0.3
FOCUS_WEIGHT = 0.7


def load_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def save_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def normalize_text(text: str) -> str:
    return html.unescape(text or "").strip()


def normalize_vector(vector: np.ndarray) -> np.ndarray:
    norm = np.linalg.norm(vector)
    return vector if norm == 0 else vector / norm


def embed_article(model: SentenceTransformer, title: str, focus: str) -> np.ndarray:
    """embed_v4.py:create_article_embedding과 같은 식(제목 0.3 + 요약 0.7)."""
    title = normalize_text(title)
    focus_embedding = model.encode("passage: " + normalize_text(focus), normalize_embeddings=True)
    if not title:
        return focus_embedding
    title_embedding = model.encode("passage: " + title, normalize_embeddings=True)
    return normalize_vector(TITLE_WEIGHT * title_embedding + FOCUS_WEIGHT * focus_embedding)


def embed_area(model: SentenceTransformer, name: str, description: str) -> np.ndarray:
    """build_areas_per_company.py:match_articles_to_areas와 같은 식."""
    return model.encode("query: " + name + ". " + (description or ""), normalize_embeddings=True)


def update_pool(company: str, pooled: dict[str, dict], assigned_ids: set[str]) -> dict[str, dict]:
    """대기 목록에서 이 회사의 못 붙은 글을 넣고(같은 글이면 덮어씀), 이번에 붙은 글은 뺀다."""
    pool = load_json(POOL_FILE) if POOL_FILE.exists() else {"companies": {}}
    entries = pool["companies"].setdefault(company, {})
    for aid in assigned_ids:
        entries.pop(aid, None)
    entries.update(pooled)
    pool["companies"] = {c: dict(sorted(e.items())) for c, e in sorted(pool["companies"].items()) if e}
    save_json(POOL_FILE, pool)
    return pool["companies"].get(company, {})


def find_company(areas_doc: list[dict], company: str) -> dict:
    for entry in areas_doc:
        if entry["company"] == company:
            return entry
    raise SystemExit(f"{company}를 찾을 수 없습니다 (areas 파일 확인)")


def published_roles(company: str) -> set[str]:
    """이 회사의 실제 게시본 조합(역할)만. 영역의 `roles`에는 게시본에
    없는 역할(예: 글이 적어 조합으로 안 만들어진 직무)이 섞여 있을 수
    있어서, `affected.json`은 실제 조합이 있는 역할로만 좁힌다 — 아니면
    C의 ⑤가 존재하지 않는 조합을 받게 된다(직접 재현해서 발견)."""
    index = load_json(PUBLISHED_DIR / "index.json")
    for entry in index["companies"]:
        if entry["name"] == company:
            return {job["slug"] for job in entry["jobs"]}
    return set()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--loop-dir", default=os.getenv("REFRESH_LOOP_DIR"), help="③ 결과가 있는 폴더 (기본: REFRESH_LOOP_DIR)"
    )
    parser.add_argument("--company", default=os.getenv("REFRESH_COMPANY"), help="기본: REFRESH_COMPANY")
    parser.add_argument("--areas-file", required=True, help="group5_areas.json 처럼 파일명만")
    parser.add_argument(
        "--pool-only", action="store_true", help="영역 파일 · affected.json 은 그대로 두고 못 붙은 글 대기 목록만 채운다"
    )
    parser.add_argument(
        "--allow-empty",
        action="store_true",
        help="기술 글이 없으면 멈추지 않고 0건으로 끝낸다 (③' 다시 판정 뒤처럼 붙일 글이 없을 수 있을 때, #341)",
    )
    args = parser.parse_args()

    if not args.loop_dir or not args.company:
        raise SystemExit("--loop-dir · --company 가 필요합니다 (또는 REFRESH_LOOP_DIR · REFRESH_COMPANY).")

    loop_dir = PROJECT_ROOT / args.loop_dir
    summaries_path = loop_dir / "summaries.json"
    summaries = load_json(summaries_path)
    new_articles = [
        s for s in summaries if s["company"] == args.company and s["engineering"]["status"] == "ok"
    ]
    if not new_articles:
        if not args.allow_empty:
            raise SystemExit(f"기술 글이 없습니다 (loop_dir={args.loop_dir}, company={args.company})")
        print(f"붙일 기술 글이 없습니다 ({args.company}) — 0건으로 끝냅니다")
        step_report_path = os.getenv("REFRESH_STEP_REPORT")
        if step_report_path:
            save_json(
                Path(step_report_path),
                {"counts": {"input": 0, "assigned": 0}, "tokens": {"input": 0, "output": 0, "cache_read": 0}, "human_touches": 0, "note": ""},
            )
        return

    areas_path = EVIDENCE_DIR / args.areas_file
    areas_doc = load_json(areas_path)
    company_entry = find_company(areas_doc, args.company)
    areas = company_entry["areas"]
    if len(areas) < 2:
        raise SystemExit("영역이 2개 미만이라 margin을 계산할 수 없습니다.")

    print(f"새 글 {len(new_articles)}건 · 영역 {len(areas)}개 ({args.company})")

    model = SentenceTransformer(MODEL_NAME)
    area_embeddings = np.stack(
        [embed_area(model, a["area_name"], a.get("area_description", "")) for a in areas]
    )

    existing_ids = {
        ev["article_id"] for a in areas for ev in a.get("evidence", [])
    }
    # 9월 재라벨이 이 영역 근거에 실제로 준 직무 — 이번에 붙이는 새 근거가 섞이기 전에 잰다
    relabeled_roles = {
        a["id"]: {role for ev in a.get("evidence", []) for role in ev.get("roles") or []} for a in areas
    }

    valid_roles = published_roles(args.company)
    def inherited_roles(area: dict) -> list[str]:
        area_roles = set(area.get("roles") or [])
        dropped = set(area.get("dropped_roles") or [])
        return sorted((area_roles - dropped) & relabeled_roles[area["id"]])

    assigned_count = 0
    same_roles_count = 0
    no_role_count = 0
    unassigned = []
    pooled: dict[str, dict] = {}
    assigned_ids: set[str] = set()
    skipped_unpublished_roles: set[str] = set()
    affected: dict[tuple[str, str], set[str]] = {}

    for article in new_articles:
        if article["article_id"] in existing_ids:
            print(f"  이미 근거로 있음, 건너뜀: {article['article_id']}")
            continue

        article_embedding = embed_article(model, article["title"], article["engineering_focus"])
        sims = cosine_similarity(article_embedding.reshape(1, -1), area_embeddings)[0]
        ranked = sorted(range(len(areas)), key=lambda i: sims[i], reverse=True)
        best_i, second_i = ranked[0], ranked[1]
        best_sim, second_sim = float(sims[best_i]), float(sims[second_i])
        margin = best_sim - second_sim
        assigned = best_sim >= ASSIGN_THRESHOLD and margin >= MARGIN_THRESHOLD
        same_roles = (
            not assigned
            and best_sim >= ASSIGN_THRESHOLD
            and bool(inherited_roles(areas[best_i]))
            and inherited_roles(areas[best_i]) == inherited_roles(areas[second_i])
        )
        if same_roles:
            assigned = True
            same_roles_count += 1

        if not assigned:
            unassigned.append(article["article_id"])
            pooled[article["article_id"]] = {
                "title": article["title"],
                "url": article["url"],
                "published_at": article.get("published_at"),
                "engineering_focus": article["engineering_focus"],
                "reason": "below_threshold" if best_sim < ASSIGN_THRESHOLD else "margin_roles_differ",
                "nearest": [
                    {"area_id": areas[i]["id"], "area_name": areas[i]["area_name"], "similarity": round(float(sims[i]), 4)}
                    for i in (best_i, second_i)
                ],
                "loop_id": loop_dir.name,
            }
            print(f"  미배정 (유사도 {best_sim:.4f}, margin {margin:.4f}): {article['title']}")
            continue
        assigned_ids.add(article["article_id"])
        if args.pool_only:
            continue

        area = areas[best_i]
        roles = inherited_roles(area)
        if not roles:
            no_role_count += 1

        evidence_item = {
            "article_id": article["article_id"],
            "title": article["title"],
            "url": article["url"],
            "similarity": round(best_sim, 4),
            "roles": roles,
            "engineering_focus": article["engineering_focus"],
            "title_only_roles": [],
        }
        area.setdefault("evidence", []).append(evidence_item)
        assigned_count += 1
        print(
            f"  ✓ {area['area_name']} (유사도 {best_sim:.4f}, margin {margin:.4f}"
            f"{' · 1 · 2위 직무 같음' if same_roles else ''}) "
            f"직무 {roles or '없음 — 재라벨이 이 영역에 직무를 주지 않음'}: {article['title']}"
        )

        for role in roles:
            if role not in valid_roles:
                skipped_unpublished_roles.add(role)
                continue
            affected.setdefault((args.company, role), set()).add("new_evidence")

    company_pool = update_pool(args.company, pooled, assigned_ids)
    print(f"대기 목록: 이번 {len(pooled)}건 · {args.company} 누적 {len(company_pool)}건 ({POOL_FILE.relative_to(PROJECT_ROOT)})")
    if args.pool_only:
        return

    company_entry["article_count"] = company_entry.get("article_count", 0) + assigned_count

    save_json(areas_path, areas_doc)

    affected_path = loop_dir / "affected.json"
    existing_affected = load_json(affected_path) if affected_path.exists() else []
    merged: dict[tuple[str, str], set[str]] = {
        (e["company"], e["role"]): set(e["reasons"]) for e in existing_affected
    }
    for key, reasons in affected.items():
        merged.setdefault(key, set()).update(reasons)
    save_json(
        affected_path,
        [{"company": c, "role": r, "reasons": sorted(reasons)} for (c, r), reasons in sorted(merged.items())],
    )

    step_report_path = os.getenv("REFRESH_STEP_REPORT")
    if step_report_path:
        note = (
            f"게시본에 없는 역할이라 영향받은 조합에서 뺌: {sorted(skipped_unpublished_roles)}"
            if skipped_unpublished_roles
            else ""
        )
        save_json(
            Path(step_report_path),
            {
                "counts": {
                    "input": len(new_articles),
                    "assigned": assigned_count,
                    "assigned_same_roles": same_roles_count,
                    "no_role": no_role_count,
                    "unassigned": len(unassigned),
                    "pooled_total": len(company_pool),
                },
                "tokens": {"input": 0, "output": 0, "cache_read": 0},
                "human_touches": 0,
                "note": note,
            },
        )

    print()
    print(
        f"배정됨 {assigned_count}(그중 1 · 2위 직무 같아 붙임 {same_roles_count} · "
        f"직무 없음 {no_role_count} — 어느 조합에도 안 들어감) · "
        f"미배정 {len(unassigned)} (어느 영역에도 안 붙음, 개수만 기록)"
    )
    if skipped_unpublished_roles:
        print(
            f"게시본에 없는 역할이라 영향받은 조합에서 뺌: {sorted(skipped_unpublished_roles)} "
            f"(evidence에는 그대로 남아있음 — roles 필드는 영역 기준)"
        )
    print(f"영역 파일 갱신: {areas_path}")
    print(f"영향받은 조합: {affected_path}")


if __name__ == "__main__":
    main()
