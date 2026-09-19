# C안 회사×직무 110회 생성 — 5인 분담 실행 가이드

`#141`(회사×직무 112회 재생성, C안)을 처리하는 안내서입니다. 원래 112개
조합이었으나 `#148`(nhn-cloud 프롬프트에 role이 안 맞는 Area/evidence가
섞여 들어간 버그) 수정으로 nhn-cloud 2건이 대상에서 빠져 현재는
**33개 회사·110개 조합**입니다. 스크립트 자체 설명은 `export_prompts.py` /
`import_responses.py` 상단 docstring을 참고하세요 — 이 문서는 **팀 5명이
어떻게 나눠서, 어떤 순서로** 돌리는지에 집중합니다.

**claude.ai 수동 복붙 대신 Claude Code 스킬을 씁니다.** 담당자별로
`.claude/skills/c-an-{이름}/SKILL.md`가 있고, Claude Code에서 "내 담당
C안 돌려줘"라고 말하면 조합마다 새 서브에이전트를 띄워 생성부터
`import_responses.py` / `run_preview.py` 실행까지 자동으로 처리합니다.
이 방식은 claude.ai 채팅 구독 쿼터가 아니라 **각자의 Claude Code
사용량/비용**을 씁니다 — 이 트레이드오프를 감수하기로 했다면 문제
없지만, 처음 쓰는 사람은 인지하고 시작하세요.

## 0. 준비물 — 공유받은 zip을 저장소 루트에 두기

프롬프트(`.txt`)와 `prompt_manifest.json`은 `data/work/`가 gitignore
대상이라 git에는 없습니다. 대신 이미 생성된 상태로 압축해 공유합니다.
받은 `c_an_ready_33companies_v2.zip`을 **저장소 루트**에 받아두기만
하면 됩니다 — 직접 압축을 풀 필요는 없습니다. 담당자 스킬(`c-an-{이름}`)을
Claude Code에서 실행하면, 스킬이 `prompt_manifest.json`이 없는 걸
확인하고 이 zip을 찾아 자동으로 풉니다.

풀리는 위치는 `data/work/c_an_generation/manual_prompts/` 아래
`prompt_manifest.json`과 `prompts/{company}__{job}.txt`(110개)입니다 —
이미 다 만들어진 상태이므로 각자 `export_prompts.py`를 따로 돌릴 필요는
없습니다.

**압축이 오래된 것 같으면(Area 카탈로그가 그 사이 바뀐 경우) 새로
받으세요.** 각자의 스킬이 실행 전에
`git log --oneline HEAD..origin/main -- data/research/tech_blog_engineering_focus_29/`로
자동으로 확인하지만, 뭔가 나오면 재생성이 필요하다는 뜻이니 새 zip을
요청하거나 본인이 직접
`PYTHONPATH=pipeline/src pipeline/.venv/bin/python3 pipeline/experiments/c_an_generation/export_prompts.py`
(인자 없이, 전체 재실행)로 다시 만드세요.

## 1. 담당 분배 (110개 조합을 5명이 16~40개씩)

회사 단위로 나눴습니다(직무는 한 회사 안에서 같이 처리하는 게 자연스러워서).
**다은 담당이 유독 많은 이유**: 원래 90개 조합을 5명이 17~19개씩 고르게
나눴는데, 그중 6개 회사(oliveyoung, com2us, hancom, kt-cloud, line-plus,
kurly)가 `#145`에서 발견된 mojibake 오염으로 한때 분배에서 빠져있다가
Area 재생성(PR #144·#135)이 끝난 뒤 다은 담당에 통째로 추가됐습니다
(18 + 22 = 40).

| 담당 | 회사 (slug) | 조합 수 | 스킬 |
|---|---|---|---|
| 유성 | daangn, yeogieotdae, sk-planet, nds, socar | 17 | `c-an-yooseong` |
| 다은 | gs-retail, myrealtrip, baemin, rapportlabs, imweb, oliveyoung, com2us, hancom, kt-cloud, line-plus, kurly | 40 | `c-an-daeun` |
| 지우 | nhn-cloud, toss, channel, megazone, inflab | 16 | `c-an-jiwoo` |
| 서현 | naver, samsung, kakao, buzzvil, ahnlab-cloudmate, kakao-cloud | 19 | `c-an-seohyun` |
| 예령 | nextree, afinit, lg-ai-research, gabia, samsung-semiconductor, upstage | 18 | `c-an-yeryeong` |

서현 담당(naver, kakao)은 본문 캐시가 큰 회사를 포함하고 있어 프롬프트가
깁니다 — 스킬이 서브에이전트에서 처리하므로 직접 신경 쓸 일은 없지만,
그만큼 생성에 시간이 조금 더 걸릴 수 있습니다.

## 2. 실행 — 각자 Claude Code에서 자기 스킬 실행

저장소를 열어둔 Claude Code에서 본인 이름의 스킬을 부릅니다. 예:

```
지우 담당 C안 돌려줘
```

스킬이 자동으로:

1. `prompt_manifest.json`에서 본인 담당 조합의 상태(완료/생성만 됨/미착수)를 확인하고,
2. 미착수 조합마다 **새 서브에이전트를 하나씩** 띄워 프롬프트 파일을 읽고 JSON 응답을 생성하고,
3. `import_responses.py`로 형식·참조 무결성을 검증하고,
4. `run_preview.py`로 게시 가능 여부를 확인해 표로 보고합니다.

**왜 조합마다 새 서브에이전트인가:** `#144`에서 실제로 12개 회사·37개
Area 제안이 전량 폐기된 사고가 있었습니다. 원인은 여러 Area를 한 대화에서
연달아 물어봐서, 모델이 매번 새로 고민하는 대신 "원문 제목 축약 + 고정
접미사 5종" 같은 자기 패턴을 반복 재생산한 것으로 추정됩니다. 조합마다
완전히 새 서브에이전트(=이전 기억이 없는 새 대화)를 쓰면 이전 답변의
영향을 안 받습니다. 그래서 스킬도 "서브에이전트 재사용 금지, 조합 하나당
Agent 호출 하나"를 절대 규칙으로 두고 있습니다.

**실제 게시(`run_publish.py`)는 스킬이 자동으로 실행하지 않습니다.**
preview 결과를 보고 게시 여부는 팀에서 따로 합의한 뒤 사용자가 승인할
때만 실행합니다. 게시 후 `data/published/` 변경분을 git에 커밋·push하는
것도 팀에 공유한 뒤 진행하세요.

### Claude Code 없이 예전 방식(claude.ai 수동 복붙)으로 하고 싶다면

`data/work/c_an_generation/manual_prompts/prompts/{company}__{job}.txt`
파일 내용을 통째로 복사해서 **회사×직무 하나당 새 대화(New Chat) 하나**에
붙여넣고, 나온 JSON을 `responses/{company_slug}__{job_slug}.json`에
그대로 저장하면 스킬이 하는 것과 동일합니다. 이 경우도 위와 같은 이유로
한 대화에 여러 건을 이어서 묻지 마세요.

## 3. 체크리스트 (담당자별)

- [ ] `c_an_ready_33companies_v2.zip`을 저장소 루트에 받아뒀는지 확인(압축은 스킬이 자동으로 풂)
- [ ] 본인 스킬(`c-an-{이름}`) 실행 — 자동으로 생성·import·preview까지 진행
- [ ] 스킬 보고에서 "재시도 필요"/"사람 확인 필요"로 표시된 조합 확인
- [ ] `below_min_blog_evidence`(저물량 제외)는 정상 동작이니 재생성하지 않기
- [ ] 게시 가능 조합이 있으면 팀에 공유 후 게시 여부 합의

## 참고

- `C_AN_SCHEMA.md` — claude.ai/스킬이 내야 하는 정확한 출력 형식
- `export_prompts.py` / `import_responses.py` 상단 docstring — 스크립트별 상세 동작
- `.claude/skills/c-an-{이름}/SKILL.md` — 담당자별 자동화 스킬 (조합 목록, 절대 규칙, 보고 형식)
- `#141` — 이 작업 전체를 추적하는 이슈
- `#144` — 위에서 언급한 실제 오염 사고 사례
- `#148` — nhn-cloud 2건이 112→110으로 줄어든 원인 버그
