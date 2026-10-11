# chat_evidence_comparison

#248 — 우리 게시본의 근거와 범용 LLM 채팅(웹 검색)이 내놓는 근거를 **같은 규칙**으로 채점해 정확도를 비교한다. 표본은 `samples.json` 의 10조합(#240 에서 합의).

비교 대상은 처음에 GPT 로 정했지만 유료 계정이 없어 **claude.ai 채팅**으로 바꿨다(#240). 우리 요약 · 제안도 Claude 로 만들었으므로, 같은 모델이면 차이가 모델 성능이 아니라 파이프라인(수집 → 검증 → 근거 연결) 몫으로 남는다.

## 순서

1. 표본 회사의 원문을 받는다 (우리 쪽 채점 재료, `data/work` 에만 저장)

       python pipeline/experiments/tech_blog_engineering_focus_29/scripts/fetch_article_content.py \
         --company "카카오" --company "우아한형제들 / 배달의민족" --company "당근마켓 / 당근" \
         --company "채널코퍼레이션 / 채널톡" --company "마이리얼트립" --company "LG AI연구원" \
         --company "버즈빌" --company "GS리테일" --company "인프랩 / 인프런" --company "농심데이터시스템(NDS)"

2. 프롬프트를 만든다 → `data/work/chat_evidence_comparison/prompts/<company>__<job>.md`

       python pipeline/experiments/chat_evidence_comparison/build_prompts.py

3. claude.ai 에서 조합마다 **새 incognito 채팅** · 웹 검색 켬 · 같은 모델로 프롬프트를 그대로 붙여넣는다. 답은 고치지 않고 `responses/_all.md` 한 파일에 `=== <company>__<job> ===` 줄과 함께 모은 뒤 나눈다. 모델 이름은 `responses/_meta.json` 에 적는다

       python pipeline/experiments/chat_evidence_comparison/split_responses.py _all.md

4. 채점한다 → `data/research/chat_evidence_comparison/scores.json` · `scores.md`

       python pipeline/experiments/chat_evidence_comparison/score.py

5. 재현성 — 일부 조합을 같은 조건으로 한 번 더 돌려 `responses/_all_run2.md` 에 모으고(`시간: 2분 30초` 줄을 넣으면 실행 시간도 기록), 첫 실행과 비교한다 → `reproducibility.md`

       python pipeline/experiments/chat_evidence_comparison/split_responses.py _all_run2.md --run run2
       python pipeline/experiments/chat_evidence_comparison/score.py --run run2
       python pipeline/experiments/chat_evidence_comparison/compare_runs.py

## 채점 규칙

근거 1건마다 본다. 판단할 수 없으면 `None`(모름)으로 두고 탈락으로 세지 않는다.

| 항목 | 뜻 |
|---|---|
| `exists` | 본문을 받을 수 있었는가. 없는 글에도 200 과 404 화면을 주는 블로그가 있어, 블로그마다 없는 주소를 한 번 열어 둔 화면과 거의 같으면 본문 없음 |
| `same_blog` | 그 회사 기술 블로그의 글인가 (호스트, `medium.com` 은 첫 경로까지) |
| `in_window` | 게시일이 게시본 `window` 안인가. 날짜는 양쪽 다 글 HTML 에서 읽고(`repair_dates.resolve_real_date`), 없으면 URL 의 날짜 |
| `title` | 적은 제목이 글 제목과 맞는가 (보조). 블로그 모든 글이 같은 페이지 제목을 내면 모름 |
| `grounded` | 요약 ↔ 원문, `grounding.is_grounded()`. 우리는 `engineering_focus`, 채팅은 근거별 `summary` |
| `quote` | 인용이 원문에 그대로 있는가 (보조). 게시본 제안의 quote 는 Git 에 없어 우리 쪽은 모름 |

판정: **확인** = `exists` · `same_blog` · `in_window` · `grounded` 가 모두 참 · **탈락** = 하나라도 거짓 · **모름** = 거짓은 없고 모름이 있음.

## 알려진 한계

- Medium(당근)은 글 HTML 에서 게시일을 읽지 못해 양쪽 다 모름이 된다
- 채팅이 같은 글의 영문판 페이지를 고르면 요약(한국어) ↔ 원문(영어) 대조가 안 돼 모름이 된다 (LG AI연구원)
- 원문 · 채팅 답 · 페이지 캐시는 `data/work` 에만 두고, Git 에는 집계와 근거별 판정만 올린다
