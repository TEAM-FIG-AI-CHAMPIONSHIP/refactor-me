# 갱신 루프 한 바퀴 — first-1223-yeogieotdae

회사 여기어때 · 수집 실행 `first-1223m` · 2026-12-23T12:22:11+00:00 ~ 2026-12-23T12:25:00+00:00 · 결과 **completed**

토큰 합계 **493,491** / 한도 600,000 (입력 + 출력 + 캐시 읽기 · 쓰기)

| 단계 | 할 일 | 담당 | 결과 | 시간(초) | 입력 토큰 | 출력 토큰 | 사람 손 | 건수 · 비고 |
|---|---|---|---|---:|---:|---:|---:|---|
| ①② | 새 글 수집 · 검증 | A | skipped |  |  |  |  | seen 0, new 19, needs_review 0, older 0, validation_pass 19, validation_fail 0, validation_unknown 0 · 수집 실행 first-1223m 사용 |
| ③ | 새 글 요약 · 기술 글 판정 | B | ok | 30.5 | 73777 | 2199 | 0 | input 19, processed 19, engineering 17, not_engineering 2 |
| ④ | 기존 영역에 붙이기 | B | ok | 13.4 | 0 | 0 | 0 | input 17, assigned 11, assigned_same_roles 0, no_role 0, unassigned 6, pooled_total 6 |
| ⑦ | 12개월 지난 근거 빼기 | B | ok | 0.1 | 0 | 0 | 0 | removed 0 |
| ⑤ | 영향받은 조합 제안 재생성 | C | ok | 125.2 | 383025 | 16002 | 0 | affected 4, combos 4, generated 4, new 5, deepen 1, new_article_evidence 6, summary_only 0, held 0, kept 33, trimmed 0, removed 0, cited_more 0, no_call 0 · claude-sonnet-5-5 · 4/4조합 생성 |
| ⑥ | 게시 파일 만들기 | C | ok | 0.2 |  |  | 0 | affected 4, published 4, new_article_evidence 36, removed_evidence 0, suggestions_after 39, suggestions_unchanged 33, cards_citing_new 6 · yeogieotdae/backend 게시; yeogieotdae/data-ai 게시; yeogieotdae/frontend 게시; yeogieotdae/mobile 게시 |
| ⑧ | 본 글 장부 갱신 | A | ok | 0.1 |  |  |  | run_id first-1223m, companies 1, records 663, baseline 0, settled 19, retry 0, skipped 0, already_seen 0, other_company 644, seen_before 1448, seen_after 1467, retry_after 0, dry_run False |
