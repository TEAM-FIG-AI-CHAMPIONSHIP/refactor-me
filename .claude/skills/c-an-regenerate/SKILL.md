---
name: c-an-regenerate
description: "C안 회사×직무 제안을 조합당 새 서브에이전트 하나로 재생성하고 import_responses.py / run_preview.py 까지 돌린다. 담당 회사 slug 를 인자로 받는다. '내 담당 C안 재생성 돌려줘', 'nextree channel inflab 재생성', '남은 조합 마저 생성' 같은 요청에 사용."
---

# C안 제안 재생성 — 담당 몫 자동화

`#161`(전량 재생성)에서 각자 맡은 회사를 처리하는 스킬이다.
`pipeline/experiments/c_an_generation/README.md` 의 "회사×직무 하나당 새 대화
하나" 를, claude.ai 복붙 대신 **Agent 도구로 조합마다 새 서브에이전트를 띄우는
방식**으로 재현한다. 서브에이전트는 이전 기억이 없는 상태로 시작하므로 "새
대화" 격리가 그대로 유지되고, `#144` 사고(한 대화에서 여러 건을 이어 물어
모델이 자기 패턴을 반복 재생산 → 12개 회사·37개 Area 전량 폐기)가 구조적으로
재발하지 않는다.

**비용은 각자의 Claude Code 사용량에서 나간다.** 표본 실측으로 프롬프트 1자당
약 3.1토큰(에이전트 오버헤드 포함)이고, 26조합 한 몫이 대략 1.5M 이다.

## 인자

담당 회사 slug 를 공백으로 구분해 받는다. **인자 없이는 실행하지 않는다** —
남의 담당 조합을 건드리는 사고를 막기 위해서다. 인자가 없으면 담당 회사를
물어보고 멈춘다.

```
nextree channel inflab com2us kurly gs-retail sk-planet hancom oliveyoung lg-ai-research samsung
```

## 절대 규칙

1. **조합 하나 = Agent 호출 하나.** 두 조합을 한 프롬프트에 같이 넣지 않는다.
2. **서브에이전트를 재사용하지 않는다.** 끝난 에이전트에 SendMessage 로 다음
   조합을 시키지 않는다 — "같은 대화에 이어 묻기" 와 같아서 `#144` 재발
   조건이 된다. 조합마다 반드시 새 `Agent(...)` 호출.
3. **응답을 손으로 고치지 않는다.** 스키마·검증에 걸리면 그 필드만 고쳐 쓰지
   말고 **그 조합 전체를 새 서브에이전트로 다시 생성**한다.
4. **이미 끝난 조합은 건너뛴다.**
   - `data/work/c_an_outputs/{company}/{job}.json` 있음 → 완전히 스킵
   - `responses/{company}__{job}.json` 만 있음 → 생성은 됐고 import 만 안 된 것.
     재생성하지 말고 import 단계부터
5. **부모(이 세션)는 프롬프트 파일을 Read 하지 않는다.** 조합당 수만 자라
   부모 컨텍스트에 올렸다가 Agent 프롬프트로 다시 넘기면 같은 내용을 두 번
   싣는다. 서브에이전트가 자기 컨텍스트에서 직접 Read 하게 시킨다.

## 0. 사전 점검

### 0-1. 브랜치와 재료가 최신인지

```bash
git fetch origin && git log --oneline HEAD..origin/feat/c-an-regenerate-all
git log --oneline HEAD..origin/main -- data/research/tech_blog_engineering_focus_29/
```

뭔가 나오면 먼저 당겨오고 프롬프트를 다시 만든다. Area 카탈로그가 낡으면
`#148` 처럼 role 이 안 맞는 evidence 가 섞인 프롬프트가 만들어진다.

### 0-2. 프롬프트 만들기

`data/work/` 는 gitignore 대상이라 각자 만들어야 한다. **zip 을 받을 필요는
없다** — 스크립트가 저장소 데이터만으로 만든다.

```bash
PYTHONPATH=pipeline/src pipeline/.venv/bin/python3 \
  pipeline/experiments/c_an_generation/export_prompts.py
```

인자 없이 돌리면 79조합 전부를 만든다(약 1.4M자). 담당분만 만들려면
`--company "넥스트리" --company "채널코퍼레이션 / 채널톡"` 처럼 **한국어
회사명**으로 좁힌다. 다만 manifest 가 그 회사들로만 덮어써지므로, 팀에서
집계할 때는 전체로 한 번 만들어 두는 편이 낫다.

`pipeline/.venv` 에 pydantic 이 없으면
`pipeline/.venv/bin/python3 -m pip install pydantic` 로 먼저 깐다 —
`pyproject.toml` 에 선언돼 있지 않아 처음 실행하면 `ModuleNotFoundError` 가 난다.

## 1. 대상 조합 정하기

`data/work/c_an_generation/manual_prompts/prompt_manifest.json` 을 읽어 인자로
받은 company_slug 에 해당하는 항목만 추린다. 각 항목을 위 절대 규칙 4 의
기준으로 `done` / `generated` / `todo` 로 분류하고, 표로 먼저 보여준 뒤
진행한다.

## 2. 생성 — 4개씩 배치로 병렬 호출

`todo` 를 **4개씩 묶어** 처리한다. 한 배치의 4개는 **같은 응답(한 턴) 안에서
Agent 호출 4개를 한꺼번에** 낸다 — 하나씩 부르고 기다리면 순차 처리가 된다.
배치를 나눠도 격리 원칙은 그대로다(각각 새 Agent 호출이다). 컨텍스트에 여유가
있으면 6~8로 올려도 된다.

각 Agent 호출:

- `description`: `"C안 생성 {company_slug}/{job_slug}"`
- `subagent_type`: 지정 안 함(기본 general-purpose)
- `run_in_background`: `false`
- `prompt`: 아래 그대로. 규칙을 부모가 요약해 넣지 않는다 — 프롬프트 파일
  자체가 SYSTEM 규칙 + DATA 를 담은 완결된 지시문이다.

````
{저장소 루트 절대경로}/data/work/c_an_generation/manual_prompts/prompts/{company}__{job}.txt
파일을 Read 도구로 처음부터 끝까지 전부 읽어라. 파일이 길어 잘리면
offset/limit 으로 나눠서라도 끝까지 다 읽어라.

그 파일은 "회사 하나 × 직무 하나에 걸린 엔지니어링 영역(Area)"에 대한
완결된 지시문이다 (SYSTEM 규칙 + DATA). 파일에 적힌 지시와 규칙을 그대로
따라 결과를 만들어라. 파일 안의 SYSTEM 규칙이 유일한 기준이다.

주의:
- DATA 의 모든 area 를 검토해 반영해라.
- area 에 "existing_proposals" 가 있으면 그대로 베끼지 말고, 이 회사·이
  직무에 맞게 다듬는 재료로만 써라.
- company/job 은 DATA 의 값을 그대로 돌려줘라.

결과를 다음 경로에 Write 도구로 저장해라 (다른 파일은 만들지 마라):
{저장소 루트 절대경로}/data/work/c_an_generation/manual_prompts/responses/{company}__{job}.json

파일 내용은 지시문이 요구한 형식의 JSON 객체 하나만 담아라 — 코드펜스(```),
설명, 주석 없이.

저장한 뒤, 너의 최종 메시지에는 JSON 본문을 넣지 말고 아래 한 줄만 써라:
saved new=<신규 개수> deepen=<심화 개수> domains=<사용한 domainId 종류 수>
````

서브에이전트가 파일에 직접 쓰게 하는 이유는 부모 컨텍스트에 응답 본문을
싣지 않기 위해서다. 배치가 끝나면 부모는 파일 존재 여부와
`json.loads` 파싱만 확인한다(내용을 읽어 들이지 않는다).

파싱 실패하거나 파일이 없으면 **그 조합만 모아 한 번 더** 새 Agent 로
재시도한다(여럿이면 한 메시지에 같이). 두 번째도 실패하면 건너뛰고 "사람
확인 필요" 로 보고한다.

## 3. import + preview

```bash
PYTHONPATH=pipeline/src pipeline/.venv/bin/python3 \
  pipeline/experiments/c_an_generation/import_responses.py
pipeline/.venv/bin/python3 pipeline/experiments/analysis_preview/run_preview.py
```

manifest 전체를 도는 스크립트라 남의 담당 응답이 없으면 그냥 건너뛴다.
출력에서 **내 담당 조합에 해당하는 줄만** 골라 정리한다.

`import_responses.py` 결과를 두 가지로 나눠 읽는다.

- **건너뜀(거부)** — 스키마 위반 · 모르는 id 인용 · **영역 밖 글을 근거로
  씀(규칙 7)** · 개수 **상한** 초과 · 카탈로그에 없는 경험 id. 전부 절대 규칙
  3 대로 **그 조합을 새 Agent 로 재생성**해서 고친다.
- **게시 제외 후보(경고)** — 개수 **하한** 미달. **재생성하지 않는다.**
  규칙 4("안 나오면 적게 내세요") 대로 적게 낸 결과일 수 있다. 그대로 두고
  아래 4절에서 센다.

`run_preview.py` 의 `below_min_blog_evidence` 도 재생성 대상이 아니다 — 그
직무에 걸린 블로그 근거가 원래 2편 미만이면 구조적으로 통과할 수 없다.

## 4. 얇은 조합 집계 (`#161` 게이트 하한 판정 입력값)

담당분을 다 끝냈으면 아래를 돌려 **출력을 그대로 팀에 공유**한다. 세 사람
숫자를 합친 게 `publishing_gate` 에 심화 하한을 넣을지 정하는 근거다
(합계 3~5개면 개별 판단 · 10개 이상이면 게이트 수정 + `index.json` 재생성).

```bash
PYTHONPATH=pipeline/src pipeline/.venv/bin/python3 -c "
import json,glob
from pathlib import Path
M={(r['company_slug'],r['job_slug']):len(r['article_ids']) for r in json.loads(Path('data/work/c_an_generation/manual_prompts/prompt_manifest.json').read_text())}
rows=[]
for f in glob.glob('data/work/c_an_outputs/*/*.json'):
    d=json.load(open(f)); k=(d['company']['slug'],d['job']['slug'])
    n=M.get(k,0)
    if n<=3: rows.append((k[0]+'/'+k[1],n,len(d['suggestions']['new']),len(d['suggestions']['deepen'])))
print('내 몫의 근거 3편 이하 조합:',len(rows),'| 그중 심화 3개 미만:',sum(1 for r in rows if r[3]<3))
for r in sorted(rows): print(f'  {r[0]:26s} 글 {r[1]} · 신규 {r[2]} · 심화 {r[3]}'+('   ← 하한 미달' if r[3]<3 else ''))
"
```

## 5. 게시는 자동으로 하지 않는다

`run_publish.py` 는 이 스킬이 돌리지 않는다. preview 결과를 사용자에게 보여
주고, 게시 여부는 팀 합의 후 사용자가 승인할 때만 실행한다. `data/published/`
변경분을 커밋·푸시하는 것도 따로 확인을 받는다.

## 최종 보고 형식

담당 조합을 다섯 가지로 나눠 표로 보고한다.

- ✅ 게시 가능 (import 통과, preview `publish: True`)
- ⚠️ 게시 제외 후보 (개수 하한 미달 — 재생성 안 함, 4절에서 셈)
- 📉 저물량 제외 (`below_min_blog_evidence` — 재생성해도 못 고침)
- 🔁 참조 무결성 거부 → 재생성했는지, 결과가 어떤지
- ⏭️ 이미 완료돼 스킵

전량 완료가 아니면 몇 개 남았는지와, 다시 부르면 남은 것부터 이어 한다는
점을 알려 준다. 마지막에 4절 집계 출력을 붙인다.
