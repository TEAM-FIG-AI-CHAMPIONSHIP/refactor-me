# C안 회사×직무 112회 생성 — 5인 분담 실행 가이드

`#141`(회사×직무 112회 재생성, C안)을 API 없이 claude.ai 채팅 UI로 나눠서
돌릴 때 쓰는 안내서입니다. 스크립트 자체 설명은 `export_prompts.py` /
`import_responses.py` 상단 docstring을 참고하세요 — 이 문서는 **팀 5명이
어떻게 나눠서, 어떤 순서로** 돌리는지에 집중합니다.

## 0. 준비물 — 공유받은 본문 캐시 압축 풀기

기사 본문(articles.json)은 원칙상 git에 커밋하지 않습니다(`data/work`가
gitignore 대상). 대신 압축 파일로 공유받습니다. 받은 `c_an_content_cache.zip`을
저장소 루트 기준 아래 경로 그대로 풀어주세요:

```
data/work/tech_blog_company_role_census/extracted/articles.json
data/work/tech_blog_engineering_focus_29/manual_content/{company_slug}.json  (12개 파일)
```

`manual_content/` 파일명은 한글 회사명이 아니라 `data/fixtures/index.json`의
**slug**입니다(예: `oliveyoung.json`, `line-plus.json`) — zip 압축이 한글
파일명을 OS마다 다르게 깨뜨리는 문제가 있어서 slug로 통일했습니다.

`export_prompts.py`가 이 두 위치를 자동으로 합쳐서 읽습니다(`load_content_cache`
참고). 본문이 없는 회사·기사는 자동으로 `engineering_focus` 요약만으로
진행되니 이 압축 파일이 없어도 스크립트 자체는 동작합니다 — 다만 있으면
훨씬 구체적인 제안이 나옵니다.

**라인플러스·CJ올리브영·컬리는 한때 본문이 깨져(mojibake) 있었는데
재수집으로 고쳐졌습니다** — 지금 압축본에는 정상 본문이 들어있습니다
(각각 68/32/15건). 혹시 이 압축본보다 오래된 사본을 갖고 계시다면
새로 받으세요. `export_prompts.py`는 어차피 `_looks_corrupted()`로
깨진 본문을 자동으로 걸러내니, 옛날 사본을 쓰셔도 결과가 틀리게
나오지는 않습니다 — 다만 이 세 회사는 요약만으로 fallback됩니다.

## 1. 담당 분배 (112개 조합을 5명이 22~23개씩)

**6개 회사(oliveyoung, com2us, hancom, kt-cloud, line-plus, kurly)는 이 분배에서 빠졌습니다** —
#145에서 발견된 mojibake 오염 때문에 Area 단위 제안을 다시 만드는 중입니다
(PR #144·#135). 그 작업이 끝나고 merge된 뒤에 따로 배분합니다. 지금은
나머지 27개 회사·90개 조합만 대상입니다.

회사 단위로 나눴습니다(직무는 한 회사 안에서 같이 처리하는 게 자연스러워서).
조합 수가 균등하도록 나눴습니다.

| 담당 | 회사 (slug) | 조합 수 |
|---|---|---|
| **1** | gs-retail, myrealtrip, baemin, rapportlabs, imweb | 18 |
| **2** | nhn-cloud, toss, channel, megazone, inflab | 18 |
| **3** | naver, samsung, kakao, buzzvil, ahnlab-cloudmate, kakao-cloud | 19 |
| **4** | nextree, afinit, lg-ai-research, gabia, samsung-semiconductor, upstage | 18 |
| **5** | daangn, yeogieotdae, sk-planet, nds, socar | 17 |

담당 3(naver, kakao)은 본문 캐시가 큰 회사를 포함하고 있어 프롬프트가
깁니다 — claude.ai에 붙여넣을 때 참고하세요.

## 2. 실행 순서 (본인 담당 회사만)

저장소 루트에서, `--company`에 **한국어 회사명**을 담당 목록만큼 반복
지정합니다 (slug가 아니라 `data/fixtures/index.json`의 `name` 값입니다).

```bash
# 예: 담당 1
PYTHONPATH=pipeline/src python3 pipeline/experiments/c_an_generation/export_prompts.py \
  --company "GS리테일" --company "마이리얼트립" --company "우아한형제들 / 배달의민족" \
  --company "라포랩스 / 퀸" --company "아임웹"
```

`data/work/c_an_generation/manual_prompts/prompts/{company}__{job}.txt`
파일과 `prompt_manifest.json`이 생깁니다.

### 2-1. 프롬프트를 claude.ai에 붙여넣기 — 반드시 지킬 것

**회사×직무 하나당 새 대화(New Chat) 하나.** 절대 한 대화에 여러 건을 이어서
묻지 마세요. `.txt` 파일 내용을 통째로 복사해서 새 대화 첫 메시지로
붙여넣고, 나온 JSON 응답을 그대로 저장하면 됩니다.

> **왜 이게 중요한가:** `#144`에서 실제로 12개 회사·37개 Area 제안이
> 전량 폐기된 사고가 있었습니다. 원인은 여러 Area를 한 대화에서 연달아
> 물어봐서, 모델이 매번 새로 고민하는 대신 "원문 제목 축약 + 고정 접미사
> 5종" 같은 자기 패턴을 반복 재생산한 것으로 추정됩니다. 회사×직무마다
> 새 대화를 쓰면 이전 답변의 영향을 안 받습니다.

응답 JSON은 manifest의 `expected_response_file` 경로 그대로 저장하세요:

```
data/work/c_an_generation/manual_prompts/responses/{company_slug}__{job_slug}.json
```

### 2-2. 가져오기 + 형식 검증

담당 회사 응답을 전부 저장했으면:

```bash
PYTHONPATH=pipeline/src python3 pipeline/experiments/c_an_generation/import_responses.py
```

manifest에 있는 모든 응답 파일(다른 담당자 것 포함)을 한 번에 처리합니다 —
본인 것만 저장돼 있으면 나머지는 "응답 파일 없음"으로 건너뜁니다. 형식이
안 맞거나(스키마 위반), 이 회사×직무 재료에 없는 `article_id`/`domainId`를
인용했으면 여기서 걸러지고 이유가 출력됩니다 — 그 경우 claude.ai에서
다시 받아서 같은 경로에 덮어쓰고 재실행하면 됩니다.

통과한 건 `data/work/c_an_outputs/{company}/{job}.json`
(C_AN_SCHEMA.md 형식)에 저장됩니다.

### 2-3. 실제 근거 검증·게시 판정 확인

```bash
python3 pipeline/experiments/analysis_preview/run_preview.py
```

quote가 실제 `engineering_focus`에 있는지, 신규 제안·블로그 근거가
게시 최소 기준을 넘는지까지 확인합니다. `data/work/published_preview/`에만
쓰고 `data/published/`는 안 건드립니다 — 실제 게시는 팀에서 따로 합의한
뒤 진행합니다.

## 3. 체크리스트 (담당자별)

- [ ] `data/work/c_an_generation/manual_prompts/prompts/`에서 내 담당 회사 프롬프트 확인
- [ ] 회사×직무 하나당 새 대화로 claude.ai에 붙여넣기
- [ ] 응답을 `responses/{company_slug}__{job_slug}.json`에 저장
- [ ] `import_responses.py` 실행 — 거절된 게 있으면 원인 확인 후 재시도
- [ ] `run_preview.py`로 내 담당 회사들이 게시 판정 나는지 확인
- [ ] 문제 있으면(근거 부족, 일반론 등) 다시 물어보고 2-1부터 반복

## 참고

- `C_AN_SCHEMA.md` — claude.ai가 내야 하는 정확한 출력 형식
- `export_prompts.py` / `import_responses.py` 상단 docstring — 스크립트별 상세 동작
- `#141` — 이 작업 전체를 추적하는 이슈
- `#144` — 위에서 언급한 실제 오염 사고 사례
