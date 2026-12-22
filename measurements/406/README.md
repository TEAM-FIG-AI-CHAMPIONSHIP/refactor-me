# #406 재측정 응답 원본

[#406 재측정 댓글](https://github.com/TEAM-FIG-AI-CHAMPIONSHIP/refactor-me/issues/406#issuecomment-7938084264)의 원본입니다. 이 브랜치의 PR(#407)은 닫았고 main 에는 들어가지 않습니다.

## 조건

- 저장소 4곳: `refactor-me`(데이터·AI), `trafficlens`(데이터·AI), `woorizip-fe`(웹 프론트엔드), `meetlink-fe`(웹 프론트엔드)
- 프롬프트: `v13`(main) · `v14`(#407) 폴더
- 모델: `claude-haiku-4-5-20251001` · `claude-sonnet-5-6`, 각 3회(`rep1`~`rep3`)
- 선별 23, 판정 2. 서비스 API 캐시를 거치지 않으려고 로컬에서 분석 호출과 판정(`reviewCandidates`)을 직접 불렀습니다.

## 파일

- `<버전>/<저장소>/files.json`: 그 저장소에 보낸 파일 목록과 형태. `outlined: true` 는 개요, `truncated: true` 는 앞부분만, 둘 다 `false` 는 전체, `extra: true` 는 8칸 밖에서 따로 보낸 배포 설정 파일입니다. v13 · v14 의 파일은 같습니다.
- `<버전>/<저장소>/<모델>__rep<N>.json`
  - `candidates`: 판정을 거친 뒤 화면에 나가는 후보. 후보마다 `statement`, `evidenceLevel`, `evidence`(경로 · 줄 · 요약), `confirmationQuestion`
  - `raw`: 판정 전 모델 응답 그대로
  - `usage`, `seconds`: 토큰과 걸린 시간
- `analyze.py`: 댓글의 표를 만든 스크립트. `python3 analyze.py measurements/406`
