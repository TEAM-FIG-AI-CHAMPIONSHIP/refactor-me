"""채팅만 근거로 고른 글이 왜 우리 게시본에 없는지 나눠 본다 (#248).

"우리 근거는 고정돼 있다" 는 정확하다는 뜻이 아니라, 여러 가능한 선택 중 하나를 얼린
것일 수 있다. 채팅(1 · 2차 합집합)이 고르고 우리 같은 조합 근거에는 없는 글마다,
우리 파이프라인의 어느 단계에서 빠졌는지 가른다.

  (같은 글을 다른 주소로 적는 블로그가 있어 — 채널톡 /articles/df1ca834 와
   /articles/make-ai-…-df1ca834 — 우리 근거와는 주소뿐 아니라 본문으로도 맞춰 본다)

  other_role     우리 영역 근거(group*_areas.json)에는 있다 — 다른 직무 · 조합으로 갔다
  not_in_area    engineering_focus(요약)까지는 왔다 — 영역(클러스터) 단계에서 빠졌다
  discoverable   지금 우리 수집 방식(A 의 RSS → sitemap, run_incremental.py)으로 찾힌다 —
                 그런데 요약 대상에 없다. 당시 수집 누락 · 기술글/직무 분류에서 빠짐 ·
                 1차 수집(9/13) 이후 게시 중 하나 (Git 에 남은 기록으로는 더 못 가른다)
  unreachable    지금 우리 수집 방식으로도 안 찾힌다 — 수집 구멍 (주소 · 제목 둘 다로 맞춰 봄)
  collect_failed 지금 이 블로그에 요청 자체가 막혔다 (403 등) — 판단 불가.
                 요청은 됐는데 그 기간 글이 안 찾히면 unreachable 이다

  python pipeline/experiments/chat_evidence_comparison/coverage_gap.py

입력: data/research/chat_evidence_comparison/scores.json · scores_run2.json (채팅 근거)
출력: data/research/chat_evidence_comparison/coverage_gap.md · coverage_gap.json
"""

import hashlib
import json
import sys
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlparse

PROJECT_ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
sys.path.insert(
    0, str(PROJECT_ROOT / "pipeline" / "experiments" / "incremental_collect" / "scripts")
)
sys.path.insert(0, str(PROJECT_ROOT / "pipeline" / "src"))

import requests
from run_incremental import (
    COMPANIES_FILE,
    HEADERS,
    collect_rss,
    discover_by_sitemap,
    resolve_blog_url,
)

from career_compass_pipeline.grounding import bigrams

RESEARCH_FOCUS = PROJECT_ROOT / "data" / "research" / "tech_blog_engineering_focus_29"
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
OUT_DIR = PROJECT_ROOT / "data" / "research" / "chat_evidence_comparison"
CONTENT_DIR = PROJECT_ROOT / "data" / "work" / "tech_blog_engineering_focus_29" / "manual_content"
CHAT_CONTENT = PROJECT_ROOT / "data" / "work" / "chat_evidence_comparison" / "chat_content.json"
FIRST_COLLECTION = "2026-09-13"  # census 첫 수집(#30)
REASONS = ("other_role", "not_in_area", "discoverable", "unreachable", "collect_failed")
SAME_CONTENT = 0.8  # 본문 bigram Jaccard 가 이 이상이면 같은 글


def normalize(url: str) -> str:
    """호스트 · 끝 슬래시 · 추적용 쿼리(utm_*, source)만 정리한다. ?seq= 처럼 글을 가리키는 쿼리는 남긴다."""
    parsed = urlparse(url.strip())
    query = [
        (k, v) for k, v in parse_qsl(parsed.query) if not (k.startswith("utm_") or k == "source")
    ]
    host = parsed.netloc.lower().removeprefix("www.")
    return f"{host}{parsed.path.rstrip('/')}" + (f"?{urlencode(query)}" if query else "")


def id_variants(url: str) -> set[str]:
    """census 의 article_id(원래 URL 의 sha256 앞 16자)를 URL 표기 차이까지 감안해 만든다."""
    parsed = urlparse(url.strip())
    bases = {url.strip(), url.strip().split("?")[0]}
    for scheme in ("https", "http"):
        for host in {
            parsed.netloc,
            parsed.netloc.removeprefix("www."),
            f"www.{parsed.netloc.removeprefix('www.')}",
        }:
            path = parsed.path.rstrip("/")
            for p in (path, f"{path}/"):
                bases.add(f"{scheme}://{host}{p}" + (f"?{parsed.query}" if parsed.query else ""))
                bases.add(f"{scheme}://{host}{p}")
    return {hashlib.sha256(b.encode("utf-8")).hexdigest()[:16] for b in bases}


def load_area_evidence() -> dict[str, dict]:
    by_url = {}
    for path in sorted(RESEARCH_FOCUS.glob("group*_areas.json")):
        for company in json.loads(path.read_text()):
            for area in company.get("areas") or []:
                for ev in area.get("evidence") or []:
                    by_url.setdefault(
                        normalize(ev["url"]),
                        {
                            "company": company["company"],
                            "article_id": ev["article_id"],
                            "roles": ev.get("roles") or [],
                        },
                    )
    return by_url


def same_article(content: str | None, company_content: dict[str, set[str]]) -> str | None:
    """본문이 우리 원문 캐시의 어느 글과 같은지 — 같으면 그 article_id."""
    if not content:
        return None
    grams = bigrams(content)
    for article_id, other in company_content.items():
        union = grams | other
        if union and len(grams & other) / len(union) >= SAME_CONTENT:
            return article_id
    return None


def norm_title(title: str | None) -> str:
    return "".join(ch for ch in (title or "").lower() if ch.isalnum())


def load_focus_ids() -> set[str]:
    ids = set()
    for path in [
        RESEARCH_FOCUS / "engineering_focus_all.json",
        *(RESEARCH_FOCUS / "engineering_focus").glob("*.json"),
    ]:
        ids |= {r["article_id"] for r in json.loads(path.read_text())}
    return ids


def blog_reachable(session: requests.Session, blog_url: str) -> bool:
    """블로그 첫 화면에 요청이 닿는가 — 막힘(403 등)과 "글이 없음" 을 가르려고 본다."""
    try:
        response = session.get(blog_url, timeout=15, stream=True)
        response.close()
    except requests.RequestException:
        return False
    return response.ok


def discoverable(
    session: requests.Session, source: dict, since: datetime
) -> tuple[set[str], set[str]]:
    """지금 A 의 수집 방식으로 찾히는 글의 (주소, 제목) 집합."""
    source = {**source, "url": resolve_blog_url(session, source["url"])}
    found, rss = collect_rss(session, source, since)
    oldest = rss.get("oldest")
    if not rss.get("rss_url") or not oldest or oldest > since.isoformat():
        found.update(discover_by_sitemap(session, source, since))
    return {normalize(u) for u in found}, {norm_title(i.get("title")) for i in found.values()} - {
        ""
    }


def main() -> None:
    samples = json.loads((HERE / "samples.json").read_text())["samples"]
    runs = [
        json.loads((OUT_DIR / name).read_text())
        for name in ("scores.json", "scores_run2.json")
        if (OUT_DIR / name).exists()
    ]
    sources = {s["name"]: s for s in json.loads(COMPANIES_FILE.read_text())}
    area_by_url = load_area_evidence()
    area_by_id = {v["article_id"]: {**v, "url": u} for u, v in area_by_url.items()}
    focus_ids = load_focus_ids()
    chat_content = json.loads(CHAT_CONTENT.read_text())
    session = requests.Session()
    session.headers.update(HEADERS)

    rows, totals = [], Counter()
    for sample in samples:
        combo_key = f"{sample['company']}/{sample['job']}"
        combo = json.loads(
            (PUBLISHED_DIR / sample["company"] / f"{sample['job']}.json").read_text()
        )
        ours = {normalize(e["url"]) for e in combo["evidence"] if e["source"] == "blog"}
        ours_ids = {e["id"].removeprefix("ev-") for e in combo["evidence"] if e["source"] == "blog"}
        cache_path = (
            CONTENT_DIR / f"{combo['company']['name'].replace('/', '_').replace(' ', '_')}.json"
        )
        company_content = {
            r["article_id"]: bigrams(r["content"]) for r in json.loads(cache_path.read_text())
        }
        chat = {}
        for run in runs:
            for c in run["combos"]:
                if c["combo"] == combo_key and "chat" in c:
                    for e in c["chat"]["evidence"]:
                        chat.setdefault(normalize(e["url"]), e)
        # 주소가 달라도 본문이 같으면 같은 글로 본다
        matched = {
            u: same_article(chat_content.get(e["url"]), company_content) for u, e in chat.items()
        }
        chat_only = {u: e for u, e in chat.items() if u not in ours and matched[u] not in ours_ids}
        if not chat_only:
            rows.append({"combo": combo_key, "chat": len(chat), "overlap": len(chat), "gaps": []})
            continue

        since = datetime.fromisoformat(combo["window"]["from"]).replace(tzinfo=UTC)
        source = sources[combo["company"]["name"]]
        reachable, reachable_titles = discoverable(session, source, since)
        blocked = not reachable and not blog_reachable(session, source["url"])
        gaps = []
        for url, e in chat_only.items():
            area = area_by_url.get(url) or area_by_id.get(matched[url])
            if area:
                reason = "other_role"
            elif id_variants(e["url"]) & focus_ids:
                reason = "not_in_area"
            elif blocked:
                reason = "collect_failed"
            elif url in reachable or norm_title(e.get("title")) in reachable_titles:
                reason = "discoverable"
            else:
                reason = "unreachable"
            totals[reason] += 1
            published = e.get("page_published_at")
            gaps.append(
                {
                    "url": e["url"],
                    "title": e.get("title"),
                    "published_at": published,
                    "after_first_collection": bool(published and published > FIRST_COLLECTION),
                    "verdict": e["verdict"],
                    "reason": reason,
                    "area_roles": area["roles"] if area else None,
                }
            )
        rows.append(
            {
                "combo": combo_key,
                "chat": len(chat),
                "overlap": len(chat) - len(chat_only),
                "gaps": gaps,
            }
        )
        print(
            f"{combo_key:28s} 채팅 {len(chat):2d} · 겹침 {len(chat) - len(chat_only):2d} · "
            + " · ".join(f"{g['reason']}" for g in gaps)
        )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "coverage_gap.json").write_text(
        json.dumps({"rows": rows, "totals": dict(totals)}, ensure_ascii=False, indent=2) + "\n"
    )
    lines = [
        "# 채팅만 고른 글은 왜 우리 근거에 없나 (#248)",
        "",
        "채팅 1 · 2차 실행 근거의 합집합 중, 우리 같은 조합 게시본 근거에 없는 글을 단계별로 가른다.",
        "",
        "- `other_role` — 우리 영역 근거에는 있다 (다른 직무 · 조합으로 감)",
        "- `not_in_area` — 요약(engineering_focus)까지 왔다가 영역 단계에서 빠짐",
        "- `discoverable` — 지금 우리 수집 방식으로 찾히지만 요약 대상에 없음 (당시 누락 · 분류 탈락 · 9/13 이후 게시)",
        "- `unreachable` — 지금 우리 수집 방식으로도 안 찾힘 (주소 · 제목 둘 다로 맞춰 봄)",
        "- `collect_failed` — 지금 이 블로그에 요청 자체가 막힘 (403 등) — 판단 불가",
        "",
        "같은 글을 다른 주소로 적는 블로그가 있어(채널톡), 우리 근거와는 본문으로도 맞춰 겹침을 센다.",
        "",
        "| 조합 | 채팅 근거 | 우리와 겹침 | " + " | ".join(REASONS) + " |",
        "|---|---:|---:|" + "---:|" * len(REASONS),
    ]
    for row in rows:
        c = Counter(g["reason"] for g in row["gaps"])
        lines.append(
            f"| `{row['combo']}` | {row['chat']} | {row['overlap']} | "
            + " | ".join(str(c[r]) for r in REASONS)
            + " |"
        )
    lines.append(
        "| **합계** | "
        + f"{sum(r['chat'] for r in rows)} | {sum(r['overlap'] for r in rows)} | "
        + " | ".join(str(totals[r]) for r in REASONS)
        + " |"
    )
    lines += [
        "",
        "## 글별",
        "",
        "| 조합 | 사유 | 게시일 | 9/13 이후 | 채팅 판정 | 제목 |",
        "|---|---|---|---|---|---|",
    ]
    for row in rows:
        for g in row["gaps"]:
            lines.append(
                f"| `{row['combo']}` | {g['reason']} | {g['published_at'] or '모름'} | {'예' if g['after_first_collection'] else ''} | {g['verdict']} | [{g['title']}]({g['url']}) |"
            )
    (OUT_DIR / "coverage_gap.md").write_text("\n".join(lines) + "\n")
    print(f"\n{dict(totals)}")


if __name__ == "__main__":
    main()
