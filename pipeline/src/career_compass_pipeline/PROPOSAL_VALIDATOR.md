# proposal_validator — 제안 근거 검증 코드

F-07 관련 파이프라인 `validate` 단계 구현.  
LLM이 생성한 제안에 붙은 근거(`quote`)가 실제 원본 문서에 존재하는지 **결정적 코드로 검증**한다.

---

## 검증 레이어

| 순서 | 레이어 | 설명 | 드롭 사유 |
|---|---|---|---|
| 1 | article_id 존재 | corpus에 해당 article_id가 없으면 탈락 | `unknown_article_id` |
| 2 | quote 겹침 | `quote` 토큰이 `engineering_focus` (또는 전체 본문)에 ≥10% 겹치는지 확인 | `quote_not_grounded` |

> **제거된 레이어 (#150).** `title` 키워드가 `engineering_focus`에 30% 이상
> 겹치는지 보는 검사가 레이어 2에 있었습니다. 할루시네이션 탐지가 목적이었지만
> 실제로 걸러낸 것은 은유적 제목(`달리는 기차 바퀴 칠하기: 7년만의 컬러 시스템
> 업데이트`)과 영문 제목 + 한글 요약(`es-toolkit: How a Small Internal
> Library…`)이었습니다. 정제된 제목은 토큰이 5개 안팎이라 한 개를 맞혀도
> 0.2여서 임계값 0.3을 넘지 못합니다. 79조합 전수에서 근거의 39%를 버렸고
> 표본 오탐률은 100%였습니다. focus가 엉뚱한 기사를 설명하는 경우는 quote
> 겹침이 그대로 잡습니다 — 그 focus에서 뽑은 quote는 근거를 얻지 못합니다.

---

## 로컬 실행 방법

### 사전 조건

```bash
# 가상환경 활성화 (프로젝트 루트 기준)
source pipeline/.venv/bin/activate

# 필요한 데이터 파일 (gitignored — 팀원에게 요청)
# - data/work/project_proposals/consolidated.json
# - data/work/tech_blog_engineering_focus_29/engineering_focus_by_article.json
# - (선택) data/work/tech_blog_company_role_census/extracted/articles.json  ← 원문 전체
```

### 기본 실행 (engineering_focus 기준)

```bash
cd /path/to/dev-career-compass
PYTHONPATH=pipeline/src python - << 'EOF'
import json
from career_compass_pipeline.proposal_validator import validate_proposals

# corpus 구성 (title 없이 engineering_focus만)
with open("data/work/tech_blog_engineering_focus_29/engineering_focus_by_article.json") as f:
    ef_map = json.load(f)
corpus = [{"article_id": aid, "title": "", "engineering_focus": focus}
          for aid, focus in ef_map.items()]

# 제안 로드
with open("data/work/project_proposals/consolidated.json") as f:
    consolidated = json.load(f)

for company in consolidated["companies"]:
    new_p, deep_p = [], []
    for s in company.get("sources", []):
        for a in s.get("areas", []):
            new_p.extend(a.get("new_proposals", []))
            deep_p.extend(a.get("deep_dive_proposals", []))

    report = validate_proposals({"new": new_p, "deep_dive": deep_p}, corpus)
    st = report["stats"]
    pct = st["kept_evidence"] / max(st["total_evidence"], 1) * 100
    print(f"{company['company_name']}: {st['kept_evidence']}/{st['total_evidence']} ({pct:.0f}%)")
EOF
```

### 원문 전체 기준 실행 (content 있는 경우 더 정확)

```python
from career_compass_pipeline.proposal_validator import validate_proposals

# 원문 content 로드 (로컬 전용)
with open("data/work/tech_blog_company_role_census/extracted/articles.json") as f:
    extracted = json.load(f)

content_by_id = {a["article_id"]: a["content"]
                 for a in extracted if a.get("content")}

# validate_proposals에 content_by_id 전달 시 원문 우선 대조
report = validate_proposals(proposals, corpus, content_by_id=content_by_id)
```

---

## 실데이터 검증 결과 (2026-09-16, 12개 회사)

> **corpus**: `engineering_focus_by_article.json` 1,338개 아티클  
> **입력**: `consolidated.json` 12개 회사, 제안 295개 근거 인용  
> **주의**: 이 표는 레이어 2(engineering_focus 유효성)가 있던 시점의 값입니다. 그 레이어는 제거됐습니다(#150).

| 회사 | 신규 | 심화 | 근거 유효 | 드롭 |
|---|---|---|---|---|
| 인프랩 | 9 | 12 | 13/22 (59%) | 9건 |
| 채널코퍼레이션 | 12 | 18 | 21/30 (70%) | 9건 |
| 카카오엔터프라이즈 | 9 | 12 | 13/21 (62%) | 8건 |
| 컬리 | 9 | 12 | 16/22 (73%) | 6건 |
| 컴투스 | 9 | 14 | 18/23 (78%) | 5건 |
| 한컴 | 9 | 14 | 14/23 (61%) | 9건 |
| CJ올리브영 | 6 | 8 | 13/14 (93%) | 1건 |
| GS리테일 | 9 | 14 | 6/23 (26%) | 17건 |
| **kt cloud** | **14** | **22** | **38/38 (100%)** | **0건 ✅** |
| LG AI연구원 | 9 | 12 | 15/21 (71%) | 6건 |
| NHN Cloud | 6 | 9 | 9/15 (60%) | 6건 |
| SK플래닛 | 9 | 16 | 29/43 (67%) | 14건 |

**전체: 295개 → 유효 205개 (69%) / 드롭 90개 / 드롭된 제안 78개**

### 드롭 사유
- 전체 드롭 사유: `quote_not_grounded`
- LLM이 원문에서 발췌한 quote 표현 ≠ engineering_focus 요약 표현 → 토큰 겹침 부족
- 원문 전체(`content`) 기준 비교 시 통과율 상승 예상 (현재 네이버·당근·kt cloud 일부 원문 미수집)

---

## API

```python
from career_compass_pipeline.proposal_validator import validate_proposals

report = validate_proposals(
    proposals={"new": [...], "deep_dive": [...]},
    corpus=[{"article_id": "...", "title": "...", "engineering_focus": "..."}],
    content_by_id={"article_id": "원문 전체..."},  # 선택
    min_quote_overlap=0.1,   # quote 겹침 임계값
)

# report 구조
# {
#   "proposals": {"new": [...], "deep_dive": [...]},  # 검증 통과한 제안만
#   "dropped_proposals": [...],                        # 드롭된 제안
#   "dropped_evidence": [...],                         # 드롭된 근거 (사유 포함)
#   "stats": {"total_evidence": N, "kept_evidence": N, "dropped_evidence": N, "dropped_proposals": N}
# }
```
