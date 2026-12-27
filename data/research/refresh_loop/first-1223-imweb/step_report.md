# 갱신 루프 한 바퀴 — first-1223-imweb

회사 아임웹 · 수집 실행 `first-1223m` · 2026-12-23T08:28:29+00:00 ~ 2026-12-23T08:30:02+00:00 · 결과 **completed**

토큰 합계 **159,438** / 한도 600,000 (입력 + 출력 + 캐시 읽기 · 쓰기)

| 단계 | 할 일 | 담당 | 결과 | 시간(초) | 입력 토큰 | 출력 토큰 | 사람 손 | 건수 · 비고 |
|---|---|---|---|---:|---:|---:|---:|---|
| ①② | 새 글 수집 · 검증 | A | skipped |  |  |  |  | seen 0, new 10, needs_review 0, older 0, validation_pass 10, validation_fail 0, validation_unknown 0 · 수집 실행 first-1223m 사용 |
| ③ | 새 글 요약 · 기술 글 판정 | B | ok | 19.9 | 38699 | 1337 | 0 | input 10, processed 10, engineering 10, not_engineering 0 |
| ④ | 기존 영역에 붙이기 | B | ok | 10.5 | 0 | 0 | 0 | input 10, assigned 7, assigned_same_roles 0, no_role 0, unassigned 3, pooled_total 3 |
| ⑦ | 12개월 지난 근거 빼기 | B | ok | 0.1 | 0 | 0 | 0 | removed 0 |
| ⑤ | 영향받은 조합 제안 재생성 | C | ok | 62.1 | 101664 | 8494 | 0 | affected 2, combos 2, generated 2, new 4, deepen 0, new_article_evidence 4, summary_only 0, held 0, kept 19, trimmed 0, removed 0, cited_more 1, no_call 0 · claude-sonnet-5-5 · 2/2조합 생성 |
| ⑥ | 게시 파일 만들기 | C | ok | 0.1 |  |  | 0 | affected 2, published 2, new_article_evidence 14, removed_evidence 0, suggestions_after 23, suggestions_unchanged 19, cards_citing_new 5 · imweb/backend 게시; imweb/data-ai 게시 |
| ⑧ | 본 글 장부 갱신 | A | ok | 0.1 |  |  |  | run_id first-1223m, companies 1, records 663, baseline 0, settled 10, retry 0, skipped 0, already_seen 0, other_company 653, seen_before 1120, seen_after 1130, retry_after 0, dry_run False |
