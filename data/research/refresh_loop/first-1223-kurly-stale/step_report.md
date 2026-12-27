# 갱신 루프 한 바퀴 — first-1223-kurly-stale

회사 컬리 · 수집 실행 `first-1223m` · 2026-12-23T12:42:17+00:00 ~ 2026-12-23T12:42:32+00:00 · 결과 **failed**

토큰 합계 **48,059** / 한도 1,000,000 (입력 + 출력 + 캐시 읽기 · 쓰기)

| 단계 | 할 일 | 담당 | 결과 | 시간(초) | 입력 토큰 | 출력 토큰 | 사람 손 | 건수 · 비고 |
|---|---|---|---|---:|---:|---:|---:|---|
| ①② | 새 글 수집 · 검증 | A | skipped |  |  |  |  | seen 0, new 3, needs_review 0, older 0, validation_pass 3, validation_fail 0, validation_unknown 0 · 수집 실행 first-1223m 사용 |
| ③ | 새 글 요약 · 기술 글 판정 | B | skipped |  |  |  |  | --from 이전 |
| ④ | 기존 영역에 붙이기 | B | skipped |  |  |  |  | --from 이전 |
| ⑦ | 12개월 지난 근거 빼기 | B | ok | 0.1 | 0 | 0 | 0 | removed 5 |
| ⑤ | 영향받은 조합 제안 재생성 | C | ok | 14.7 | 33051 | 1142 | 0 | affected 3, combos 3, generated 3, new 0, deepen 0, new_article_evidence 0, summary_only 0, held 0, kept 11, trimmed 0, removed 9, cited_more 0, no_call 0 · claude-sonnet-5-5 · 3/3조합 생성 |
| ⑥ | 게시 파일 만들기 | C | failed | 0.1 |  |  | 0 | affected 3, published 2, new_article_evidence 2, removed_evidence 3, suggestions_after 9, suggestions_unchanged 9, cards_citing_new 1 · kurly/backend 미게시 below_min_blog_evidence; kurly/data-ai 게시; kurly/frontend 게시 |
| ⑧ | 본 글 장부 갱신 | A | not_run |  |  |  |  |  |

**멈춘 곳: ⑥ 게시 파일 만들기 (failed)** — 이 단계부터 다음.
