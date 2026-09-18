---
name: c-an-daeun
description: "다은 담당 C안 회사×직무 40개 조합(gs-retail, myrealtrip, baemin, rapportlabs, imweb, oliveyoung, com2us, hancom, kt-cloud, line-plus, kurly)을 claude.ai 수동 복붙 대신 Claude Code Agent 서브에이전트로 조합당 하나씩(=새 대화 하나씩) 생성하고, import_responses.py / run_preview.py까지 자동 실행한다. '다은 담당 C안 돌려줘', 'C안 생성 마저 해줘', '남은 조합 생성' 같은 요청에 사용."
---

# C안 생성 — 다은 담당 40개 조합 자동화

`#141`(회사×직무 112회 재생성, C안) 중 다은 담당분을 처리하는 스킬이다.
`pipeline/experiments/c_an_generation/README.md`(팀 안내서)의 2번 —
"claude.ai에서 회사×직무 하나당 새 대화 하나" — 를 그대로 재현하되,
claude.ai 웹 UI 복붙 대신 **Agent 도구로 조합마다 완전히 새로운
서브에이전트를 띄우는 방식**으로 자동화한다. 서브에이전트는 매번 이전
기억이 전혀 없는 상태로 시작하므로 "새 대화" 격리 효과가 그대로
재현되고, `#144`에서 실제로 있었던 사고(한 대화에서 여러 Area를 연달아
물어봐서 모델이 "원문 제목 축약 + 고정 접미사" 같은 자기 패턴을 반복
재생산 → 12개 회사·37개 Area 전량 폐기)가 구조적으로 재발하지 않는다.

**중요한 트레이드오프**: 원래 안내서 제목이 "API 없이"인 이유는
claude.ai 채팅 구독 쿼터를 쓰고 API 비용을 피하기 위해서였다. 이
스킬은 그 반대로 **이 세션(Claude Code)의 사용량/비용으로 처리한다.**
이 방식을 쓰기로 했다면 문제 없지만, 다른 사람이 이 스킬을 재사용하기
전에 이 트레이드오프를 인지시킬 것.

**이 프롬프트는 `#148`(회사×직무 112회 재생성 중 발견된 stale 프롬프트
버그 — Area 82/90개 조합에서 evidence가 role과 안 맞게 섞여 들어가
있었음)이 수정된 뒤 캐시 없이 전체 재생성된 버전이다** — 본문
(`content`) 없이 `engineering_focus` 요약만 있지만, quote 검증은 원래
`engineering_focus` 기준이라 근거 인용 정확도에는 영향이 없다. Area
`roles`와 evidence별 role 필터링(`_areas_for_job`, 2단계 전부)이 이미
반영돼 있으므로, 여기 실린 프롬프트를 그대로 쓰면 된다.

## 대상 40개 조합 (고정)

이 스킬은 아래 40개 조합 **전용**이다. 다른 담당자 회사를 처리하려면
새 스킬을 만들어야 한다 (의도적으로 범용화하지 않음 — 실수로 남의
담당 조합을 건드리는 사고를 막기 위함).

| company_slug | job_slug | prompt_file | expected_response_file |
|---|---|---|---|
| gs-retail | backend | `data/work/c_an_generation/manual_prompts/prompts/gs-retail__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/gs-retail__backend.json` |
| gs-retail | data-ai | `data/work/c_an_generation/manual_prompts/prompts/gs-retail__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/gs-retail__data-ai.json` |
| gs-retail | frontend | `data/work/c_an_generation/manual_prompts/prompts/gs-retail__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/gs-retail__frontend.json` |
| gs-retail | mobile | `data/work/c_an_generation/manual_prompts/prompts/gs-retail__mobile.txt` | `data/work/c_an_generation/manual_prompts/responses/gs-retail__mobile.json` |
| myrealtrip | backend | `data/work/c_an_generation/manual_prompts/prompts/myrealtrip__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/myrealtrip__backend.json` |
| myrealtrip | data-ai | `data/work/c_an_generation/manual_prompts/prompts/myrealtrip__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/myrealtrip__data-ai.json` |
| myrealtrip | frontend | `data/work/c_an_generation/manual_prompts/prompts/myrealtrip__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/myrealtrip__frontend.json` |
| myrealtrip | mobile | `data/work/c_an_generation/manual_prompts/prompts/myrealtrip__mobile.txt` | `data/work/c_an_generation/manual_prompts/responses/myrealtrip__mobile.json` |
| baemin | backend | `data/work/c_an_generation/manual_prompts/prompts/baemin__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/baemin__backend.json` |
| baemin | data-ai | `data/work/c_an_generation/manual_prompts/prompts/baemin__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/baemin__data-ai.json` |
| baemin | frontend | `data/work/c_an_generation/manual_prompts/prompts/baemin__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/baemin__frontend.json` |
| baemin | mobile | `data/work/c_an_generation/manual_prompts/prompts/baemin__mobile.txt` | `data/work/c_an_generation/manual_prompts/responses/baemin__mobile.json` |
| rapportlabs | backend | `data/work/c_an_generation/manual_prompts/prompts/rapportlabs__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/rapportlabs__backend.json` |
| rapportlabs | data-ai | `data/work/c_an_generation/manual_prompts/prompts/rapportlabs__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/rapportlabs__data-ai.json` |
| rapportlabs | frontend | `data/work/c_an_generation/manual_prompts/prompts/rapportlabs__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/rapportlabs__frontend.json` |
| imweb | backend | `data/work/c_an_generation/manual_prompts/prompts/imweb__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/imweb__backend.json` |
| imweb | data-ai | `data/work/c_an_generation/manual_prompts/prompts/imweb__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/imweb__data-ai.json` |
| imweb | frontend | `data/work/c_an_generation/manual_prompts/prompts/imweb__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/imweb__frontend.json` |
| oliveyoung | backend | `data/work/c_an_generation/manual_prompts/prompts/oliveyoung__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/oliveyoung__backend.json` |
| oliveyoung | data-ai | `data/work/c_an_generation/manual_prompts/prompts/oliveyoung__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/oliveyoung__data-ai.json` |
| oliveyoung | frontend | `data/work/c_an_generation/manual_prompts/prompts/oliveyoung__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/oliveyoung__frontend.json` |
| oliveyoung | mobile | `data/work/c_an_generation/manual_prompts/prompts/oliveyoung__mobile.txt` | `data/work/c_an_generation/manual_prompts/responses/oliveyoung__mobile.json` |
| com2us | backend | `data/work/c_an_generation/manual_prompts/prompts/com2us__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/com2us__backend.json` |
| com2us | data-ai | `data/work/c_an_generation/manual_prompts/prompts/com2us__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/com2us__data-ai.json` |
| com2us | frontend | `data/work/c_an_generation/manual_prompts/prompts/com2us__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/com2us__frontend.json` |
| com2us | mobile | `data/work/c_an_generation/manual_prompts/prompts/com2us__mobile.txt` | `data/work/c_an_generation/manual_prompts/responses/com2us__mobile.json` |
| hancom | backend | `data/work/c_an_generation/manual_prompts/prompts/hancom__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/hancom__backend.json` |
| hancom | data-ai | `data/work/c_an_generation/manual_prompts/prompts/hancom__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/hancom__data-ai.json` |
| hancom | frontend | `data/work/c_an_generation/manual_prompts/prompts/hancom__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/hancom__frontend.json` |
| kt-cloud | backend | `data/work/c_an_generation/manual_prompts/prompts/kt-cloud__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/kt-cloud__backend.json` |
| kt-cloud | data-ai | `data/work/c_an_generation/manual_prompts/prompts/kt-cloud__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/kt-cloud__data-ai.json` |
| kt-cloud | frontend | `data/work/c_an_generation/manual_prompts/prompts/kt-cloud__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/kt-cloud__frontend.json` |
| kt-cloud | mobile | `data/work/c_an_generation/manual_prompts/prompts/kt-cloud__mobile.txt` | `data/work/c_an_generation/manual_prompts/responses/kt-cloud__mobile.json` |
| line-plus | backend | `data/work/c_an_generation/manual_prompts/prompts/line-plus__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/line-plus__backend.json` |
| line-plus | data-ai | `data/work/c_an_generation/manual_prompts/prompts/line-plus__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/line-plus__data-ai.json` |
| line-plus | frontend | `data/work/c_an_generation/manual_prompts/prompts/line-plus__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/line-plus__frontend.json` |
| line-plus | mobile | `data/work/c_an_generation/manual_prompts/prompts/line-plus__mobile.txt` | `data/work/c_an_generation/manual_prompts/responses/line-plus__mobile.json` |
| kurly | backend | `data/work/c_an_generation/manual_prompts/prompts/kurly__backend.txt` | `data/work/c_an_generation/manual_prompts/responses/kurly__backend.json` |
| kurly | data-ai | `data/work/c_an_generation/manual_prompts/prompts/kurly__data-ai.txt` | `data/work/c_an_generation/manual_prompts/responses/kurly__data-ai.json` |
| kurly | frontend | `data/work/c_an_generation/manual_prompts/prompts/kurly__frontend.txt` | `data/work/c_an_generation/manual_prompts/responses/kurly__frontend.json` |

`.../`는 `data/work/c_an_generation/manual_prompts/prompts` / `data/work/c_an_generation/manual_prompts/responses`.

`args`로 특정 company_slug를 하나 이상 받으면 그 회사의 조합만 대상으로
좁힌다. 인자가 없으면 40개 중 아직 안 끝난 것 전부를 대상으로 한다.

## 0. 시작 전

### 0-1. 프롬프트 준비 — manifest 없으면 zip 자동 압축 해제

`data/work/c_an_generation/manual_prompts/prompt_manifest.json`이 없으면
(이 디렉터리는 gitignore 대상이라, 새로 clone했거나 처음 받은
컴퓨터에는 없는 게 정상이다) 저장소 루트에서 압축 파일을 찾는다:

```bash
ls c_an_ready_*.zip 2>/dev/null
```

찾으면 저장소 루트에 그대로 푼다(여러 개 매칭되면 파일명의 버전/날짜가
가장 최신인 것을 쓴다):

```bash
unzip -o <파일명> -d .
```

zip도 없으면 담당자에게 `c_an_ready_*.zip`을 받아 저장소 루트에 둔 뒤
다시 실행해달라고 안내하고 멈춘다 — 프롬프트 없이는 진행할 수 없다.

manifest가 이미 있으면(이미 직접 `export_prompts.py`를 돌렸거나, 이전에
압축을 풀어놨거나) 이 단계는 그냥 건너뛴다 — 무해한 확인일 뿐이니 매번
실행해도 된다.

### 0-2. 프롬프트가 최신인지 확인

`data/work/c_an_generation/manual_prompts/`는 gitignore 대상이지만,
그 재료가 되는 Area 카탈로그(`data/research/tech_blog_engineering_focus_29/
group*_areas.json`)는 git 추적 대상이다. 이 카탈로그가 로컬에서
낡아 있으면(`git fetch`+`git log HEAD..origin/main` 확인) 프롬프트가
현재 role 필터링·게시 게이트 기준과 어긋나는 조합을 만들어낼 수 있다
(`#148` 참고 — Area의 `roles`가 빈 배열인데도 프롬프트에 포함되거나,
evidence가 해당 직무 role과 안 맞는데도 딸려 들어가는 식이 실제로
있었다). 스킬 실행 전에:

```bash
git fetch origin && git log --oneline HEAD..origin/main -- data/research/tech_blog_engineering_focus_29/
```

뭔가 나오면 `git pull --ff-only origin main`으로 반영한 뒤
`PYTHONPATH=pipeline/src pipeline/.venv/bin/python3 pipeline/experiments/c_an_generation/export_prompts.py`
(인자 없이, 전체 재실행)로 프롬프트를 다시 만들고 나서 진행한다 — 이미
만들어둔 `responses/`·`data/work/c_an_outputs/`는 그대로 남지만, 재생성된
프롬프트의 area_ids/article_ids가 바뀌었을 수 있으니 이미 만든 응답도
`run_preview.py`로 다시 한번 확인해야 한다. (0-1에서 zip을 방금 풀었을
뿐이라면 이 재생성은 보통 필요 없다 — zip 자체가 이미 최신 기준으로
만들어졌기 때문이다. 그래도 확인은 한 번 해두면 안전하다.)

## 절대 규칙

1. **조합 하나 = Agent 호출 하나.** 두 개 이상의 조합을 한 Agent
   프롬프트에 같이 넣지 않는다.
2. **서브에이전트를 재사용하지 않는다.** 한 조합 처리가 끝난 서브
   에이전트에 SendMessage로 이어서 다음 조합을 시키지 않는다 — 그건
   "같은 대화에 이어서 묻기"와 동일해서 `#144` 사고 재발 조건이 된다.
   조합마다 반드시 새 `Agent(...)` 호출.
3. **응답을 손으로 고치지 않는다.** JSON이 스키마를 못 지키거나
   `import_responses.py`/`run_preview.py`에서 걸리면, 그 필드만 고쳐
   쓰지 말고 **그 조합 전체를 새 서브에이전트로 다시 생성**한다 (한
   대화의 패턴이 답습되는 걸 막는다는 원 취지와 동일).
4. **이미 끝난 조합은 건너뛴다** (재실행 시 비용 낭비 방지):
   - `data/work/c_an_outputs/{company}/{job}.json`이 이미 있으면 →
     이미 import까지 끝난 것. 완전히 스킵.
   - 그게 없는데 `responses/{company}__{job}.json`은 있으면 → 생성은
     끝났고 import만 안 된 것. 재생성하지 말고 import 단계부터.

## 절차

### 1. 대상 조합 결정

`data/work/c_an_generation/manual_prompts/prompt_manifest.json`을 읽어
위 40개 슬러그(또는 args로 좁힌 부분집합)에 해당하는 항목만 추린다.
각 항목마다 `data/work/c_an_outputs/{company_slug}/{job_slug}.json`과
`responses/{company_slug}__{job_slug}.json` 존재 여부를 확인해 상태를
셋 중 하나로 분류한다: `done`(outputs 있음, 스킵) / `generated`(response만
있음, import부터) / `todo`(둘 다 없음, 생성부터).

### 2. `todo` 조합 생성 — 배치 단위 병렬 Agent

**`todo` 조합을 4개씩 묶어(배치) 처리한다.** 한 배치 안의 4개는 순서대로
하나씩 부르고 기다리는 게 아니라, **같은 응답(한 턴) 안에서 Agent 호출
4개를 한꺼번에** 낸다 — 이 하네스는 한 메시지에 독립적인 도구 호출이
여러 개 있으면 동시에 실행하고, 전부 끝난 뒤 결과를 모아서 돌려준다.
이렇게 호출을 묶어 내는 것 자체가 병렬 실행이다. 마지막 배치는 4개
미만일 수 있다(남은 만큼만). 배치 크기를 늘리면(최대 6~8) 더 빨리
끝나지만, 한 배치의 응답을 전부 받은 뒤 한꺼번에 검증하므로 부모
컨텍스트가 그만큼 빨리 찬다 — 기본은 4, 컨텍스트 여유가 있으면 늘려도
된다. **배치를 나눈다고 격리 원칙(조합=새 Agent, 재사용 금지)이 깨지는
건 아니다** — 동시에 4개를 부르든 하나씩 부르든 각각은 여전히 완전히
새로운 독립된 Agent 호출이다.

배치 안 각 조합에 대해 (4개 동시에 적용):

1. **부모(지금 이 세션)는 `prompt_file`을 직접 Read로 읽지 않는다.**
   조합당 수천~수만 토큰짜리 파일이라 부모 컨텍스트에 먼저 통째로
   실었다가 다시 Agent 프롬프트에 붙여넣으면 같은 내용을 두 번 로드해
   컨텍스트/토큰을 낭비한다. 대신 **서브에이전트가 자기 컨텍스트 안에서
   직접 그 파일을 Read하게** 시킨다.
2. Agent 도구를 호출한다:
   - `description`: `"C안 생성 {company_slug}/{job_slug}"`
   - `prompt`: 아래 템플릿처럼, 파일 경로를 주고 그 파일을 읽어 파일에
     적힌 지시를 그대로 따르라고 지시한다 (파일 자체가 이미 SYSTEM
     규칙 + DATA를 포함한 완결된 프롬프트이므로 부모가 내용을 요약·
     설명할 필요가 없다):

     ```
     {절대경로 또는 저장소 루트 기준 prompt_file 경로} 파일을 Read
     도구로 전체 내용을 읽어라. 그 파일은 "회사×직무 하나에 걸린
     엔지니어링 영역"에 대한 완결된 지시문(SYSTEM 규칙 + DATA)이다.
     파일에 적힌 지시를 그대로 따라 결과를 만들어라. DATA의 area에
     "proposals" 필드가 있으면 그것을 그대로 베끼지 말고 이 회사·이
     직무에 맞게 다듬는 재료로 사용해라. 출력은 파일이 요구하는 형식의
     JSON 객체 하나만, 코드블록 없이, 다른 설명 없이 내라. 파일이 여러
     줄에 걸쳐 있어도 끝까지 다 읽고 DATA의 모든 area를 반영해라.
     ```
   - `subagent_type`: 지정하지 않음(기본 general-purpose) — Read 도구만
     있으면 되고, 이 기본 에이전트가 Read를 포함한 전체 도구에 접근
     가능하다.
   - `run_in_background`: `false`. 대신 배치 안 4개의 Agent 호출을
     **한 메시지에 같이** 낸다 — 하나 부르고 기다렸다가 다음을 부르는
     식이면 순차 처리가 된다. `run_in_background: true`는 쓰지 않는다
     (결과가 나중에 알림으로 따로 오는 방식이라, 배치를 한 번에 검증하는
     이 흐름과 안 맞는다).
3. 배치의 4개 응답이 모두 도착한 뒤 **각 응답마다** 아래를 적용한다
   (검증은 응답이 다 모인 뒤 순서대로 해도 되고, 도착한 순서대로 해도
   무방 — 병렬은 호출 단계에서만 필요하고 검증은 어차피 가벼운 로컬
   연산이다):
   - 최종 응답 텍스트를 받는다. 방어적으로: 앞뒤 공백 제거, 혹시
     ` ```json ` 같은 코드펜스로 감쌌으면 벗겨내고, 첫 `{`부터 마지막
     `}`까지만 취한다.
   - `json.loads`로 파싱 시도. 실패하거나, 최상위에 `company`/`job`/
     `suggestions.new`/`suggestions.deepen`이 없거나, `company.slug`/
     `job.slug`가 그 조합의 것과 다르면 **실패 처리**.
4. 그 배치에서 실패한 조합이 있으면: 실패한 조합들만 모아 **한 번씩만**
   새 Agent를 재시도로 다시 호출한다(이것도 실패한 게 여럿이면 한
   메시지에 같이 낸다 — 마찬가지로 병렬). 재시도도 실패하면 그 조합은
   건너뛰고 마지막 요약에 "재시도 필요"로
   기록한다 (파일이 비정상적으로 크거나 SYSTEM 규칙이 애매할 수 있음 —
   사람이 봐야 함).
5. 성공한 것은 `responses/` 디렉토리가 없으면 만들고, 파싱된 JSON을
   `expected_response_file` 경로에 그대로 저장한다 (pretty print해도
   무방, 스키마만 지키면 됨).
6. 배치를 끝냈으면 다음 배치(남은 `todo` 중 4개)로 넘어간다. 더 없으면
   3번으로 간다.

### 3. import + preview 실행

`todo`/`generated` 조합을 모두 처리했으면:

```bash
PYTHONPATH=pipeline/src pipeline/.venv/bin/python3 pipeline/experiments/c_an_generation/import_responses.py
```

(`pipeline/.venv`에 `pydantic`이 없으면 `pipeline/.venv/bin/python3 -m pip
install pydantic`으로 먼저 설치한다 — 저장소 `pyproject.toml`에는 이
의존성이 선언돼 있지 않아 처음 실행하면 `ModuleNotFoundError`가 난다.)

manifest 전체를 도는 스크립트라 다른 담당자 응답이 없어도 그냥
건너뛴다. 출력에서 **다은 담당 40개 조합**에 해당하는 줄만 골라
성공/거부(사유 포함)를 정리한다. 거부된 조합은 원인을 확인:

- 스키마 위반(필드 누락 등) → 2번 절차로 돌아가 그 조합만 새 Agent로
  재생성.
- `domainId`/`article_id`가 이 회사·직무 재료에 없는 값 인용 → 마찬가지로
  재생성 (프롬프트 DATA에 있는 id만 쓰라는 지시를 서브에이전트가 못
  지킨 것).

이어서:

```bash
pipeline/.venv/bin/python3 pipeline/experiments/analysis_preview/run_preview.py
```

다은 담당 회사(gs-retail, myrealtrip, baemin, rapportlabs, imweb, oliveyoung, com2us, hancom, kt-cloud, line-plus, kurly)에 해당하는
결과만 골라 게시 판정(`publish: True/False`)과 사유를 요약한다.
`data/work/published_preview/`에만 쓰고 `data/published/`는 안
건드리는 미리보기이므로 안전하게 반복 실행 가능하다.

**`below_min_blog_evidence`는 버그가 아니다.** 그 회사·직무에 role이
맞는 블로그 근거(article)가 원래 2편 미만이면(`publishing_gate.py`의
`DEFAULT_MIN_BLOG_EVIDENCE=2`), 응답을 아무리 잘 써도 구조적으로
통과할 수 없다 — 재생성 대신 "저물량 제외"로 보고하고 넘어간다.
`unknown domain`/`unknown evidence`(참조 무결성 오류)만 재생성으로
고칠 수 있는 문제다.

### 4. 실제 게시는 자동 실행하지 않는다

`run_publish.py`는 이 스킬이 자동으로 돌리지 않는다. preview 결과를
사용자에게 보여주고, 게시 판정 난 조합이 있으면 "지금 `run_publish.py`
돌릴까요?"라고 물어본 뒤 승인 시에만 실행한다. 게시 후 `data/published/`
변경분을 git에 커밋·push하는 것도 별도로 사용자 확인을 받는다 (원래
안내서도 "push 전 팀에 공유 권장"이라고 명시).

## 최종 보고 형식

40개 조합을 다음 다섯 가지로 분류해 표로 보고한다:

- ✅ 게시 가능 (import 통과, preview `publish: True`)
- 📉 저물량 제외 (`below_min_blog_evidence` — 재생성해도 못 고침, 정상 동작)
- ⚠️ import/preview 거부(참조 무결성) → 재생성 후 다시 확인 필요
- 🔁 생성 2회 실패 → 사람 확인 필요
- ⏭️ 이미 완료돼 있어 스킵함

전량 완료가 아니면 몇 개 남았는지, 다음에 이 스킬을 다시 부르면
남은 것부터 이어서 한다는 점을 알려준다.
