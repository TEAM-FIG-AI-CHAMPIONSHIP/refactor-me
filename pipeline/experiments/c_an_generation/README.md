# C안 회사×직무 112회 생성 — 5인 분담 실행 가이드

`#141`(회사×직무 112회 재생성, C안)을 API 없이 claude.ai 채팅 UI로 나눠서
돌릴 때 쓰는 안내서입니다. 스크립트 자체 설명은 `export_prompts.py` /
`import_responses.py` 상단 docstring을 참고하세요 — 이 문서는 **팀 5명이
어떻게 나눠서, 어떤 순서로** 돌리는지에 집중합니다.

## 0. 준비물 — 담당 회사 프롬프트 압축 풀기

**프롬프트는 이미 다 만들어서 회사별로 나눠드렸습니다.** 33개 회사
전체가 준비돼 있습니다(`c_an_ready_8companies.zip` — 이미 완성된 제안
재료로 생성, `c_an_ready_27companies.zip`, `c_an_ready_6companies.zip`
— #145 mojibake 재생성분까지 포함). 받은 압축 파일을 저장소 루트에
그대로 풀면 아래 경로가 생깁니다:

```
data/work/c_an_generation/manual_prompts/prompts/{company_slug}__{job_slug}.txt
data/work/c_an_generation/manual_prompts/prompt_manifest.json
```

**본인 담당 회사(slug)에 해당하는 `.txt` 파일만 찾아서 바로 2-1(claude.ai
붙여넣기)부터 시작하면 됩니다.** 아래 "1. 담당 분배" 표에서 슬러그를
확인하세요.

`export_prompts.py`를 직접 돌릴 필요는 없습니다 — 그건 프롬프트를
**새로 만들거나 다시 만들 때만** 필요합니다(예: 담당 회사가 바뀌었거나,
Area 제안이 갱신돼서 재료를 새로 반영해야 할 때). 그럴 땐 본문 캐시
압축(`c_an_content_cache.zip`, `data/work/tech_blog_company_role_census/
extracted/articles.json` + `manual_content/{company_slug}.json`)이
따로 필요하니 요청하세요.

**라인플러스·CJ올리브영·컬리는 한때 본문이 깨져(mojibake) 있었는데
재수집·재생성으로 고쳐졌습니다** — 지금 드린 프롬프트에는 정상 본문과
정상 Area 제안이 반영돼 있습니다.

## 1. 담당 분배 (112개 조합을 5명이 22~23개씩)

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

**추가로 6개 회사(oliveyoung, com2us, hancom, kt-cloud, line-plus, kurly)도
이제 프롬프트가 준비됐습니다** (`c_an_ready_6companies.zip`, 22개 조합) —
#145 mojibake 재수집·Area 제안 재생성(PR #144·#135)이 main에 merge돼서
프롬프트에 반영해뒀습니다. 위 표엔 아직 안 나눠져 있으니, 이 6곳은
팀에서 추가로 배분하거나 원하는 사람이 먼저 집어가면 됩니다.

## 2. 실행 순서 (본인 담당 회사만)

> **(선택) 프롬프트를 새로 만들거나 다시 만들어야 할 때만** — 이미 받은
> 압축을 그대로 쓸 거면 이 단계는 건너뛰고 2-1로 가세요.
>
> 저장소 루트에서, `--company`에 **한국어 회사명**을 담당 목록만큼 반복
> 지정합니다 (slug가 아니라 `data/fixtures/index.json`의 `name` 값입니다).
> 본문 캐시(0번 항목)가 로컬에 있어야 재료가 실립니다.
>
> ```bash
> # 예: 담당 1
> PYTHONPATH=pipeline/src python3 pipeline/experiments/c_an_generation/export_prompts.py \
>   --company "GS리테일" --company "마이리얼트립" --company "우아한형제들 / 배달의민족" \
>   --company "라포랩스 / 퀸" --company "아임웹"
> ```
>
> `data/work/c_an_generation/manual_prompts/prompts/{company}__{job}.txt`
> 파일과 `prompt_manifest.json`이 새로 생깁니다(기존 것을 덮어씁니다).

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

### 2-3. 근거 검증·게시 판정 미리보기

```bash
python3 pipeline/experiments/analysis_preview/run_preview.py
```

quote가 실제 `engineering_focus`에 있는지, 신규 제안·블로그 근거가
게시 최소 기준을 넘는지까지 확인합니다. `data/work/published_preview/`에만
쓰고 `data/published/`는 안 건드립니다 — 실제로 반영되는 게 아니라
결과만 미리 봅니다.

### 2-4. 실제 게시

`publish.py`(#143)가 merge돼서 이제 이 단계까지 바로 할 수 있습니다.

```bash
python3 pipeline/experiments/analysis_preview/run_publish.py
```

게시 판정(`publish: True`)이 난 조합만 `data/published/{company}/{job}.json`
에 쓰고 `data/published/index.json`을 갱신합니다. **git에 실제로 커밋할
대상은 여기서 나온 `data/published/` 변경분입니다** — `data/work/` 밑은
전부 gitignore라 커밋 대상이 아닙니다.

```bash
git add data/published/
git commit -m "..."
```

## 3. 체크리스트 (담당자별)

- [ ] 받은 압축 파일을 저장소 루트에 풀고 `data/work/c_an_generation/manual_prompts/prompts/`에서 내 담당 회사 프롬프트 확인 (새로 만들 필요 없음)
- [ ] 회사×직무 하나당 새 대화로 claude.ai에 붙여넣기
- [ ] 응답을 `responses/{company_slug}__{job_slug}.json`에 저장
- [ ] `import_responses.py` 실행 — 거절된 게 있으면 원인 확인 후 재시도
- [ ] `run_preview.py`로 내 담당 회사들이 게시 판정 나는지 확인
- [ ] 문제 있으면(근거 부족, 일반론 등) 다시 물어보고 2-1부터 반복
- [ ] 게시 판정 난 것들은 `run_publish.py`로 실제 게시 → `data/published/` 커밋·push (push 전 팀에 공유 권장)

## 참고

- `C_AN_SCHEMA.md` — claude.ai가 내야 하는 정확한 출력 형식
- `export_prompts.py` / `import_responses.py` 상단 docstring — 스크립트별 상세 동작
- `#141` — 이 작업 전체를 추적하는 이슈
- `#144` — 위에서 언급한 실제 오염 사고 사례
