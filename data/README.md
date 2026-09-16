# Data

웹 애플리케이션과 데이터 파이프라인 사이의 파일 기반 경계입니다.

## Directories

- fixtures: 파이프라인 완성 전 프론트 개발과 테스트에 사용하는 가짜 데이터
- published: 검증을 통과해 웹에 제공할 최종 구조화 데이터

수집 원문과 분석 중간 결과는 raw, work, intermediate 디렉터리에 둘 수 있지만 Git에는 커밋하지 않습니다.

## published 로 가는 길 — 두 칸이 비어 있습니다

`published` 는 아직 비어 있고 웹은 `fixtures` 를 읽고 있습니다. 파이프라인
산출물이 화면에 닿으려면 네 칸이 이어져야 하는데 지금 둘이 끊겨 있습니다.

| | 하는 일 | 지금 |
| --- | --- | --- |
| 1 | 제안에 `coversItemIds`/`fromItemIds` 를 붙인다 | **없음** — `generate_project_proposals.py` 의 `Proposal` 은 title·description·evidence 까지만 만듭니다 |
| 2 | 카탈로그에 없는 id 를 거르고 0개인 제안을 뺀다 | **코드는 있고 호출부가 없음** — `experience_linker.py` 를 아무도 부르지 않습니다 |
| 3 | 연구 산출물을 `published/{회사}/{직무}.json` 으로 옮긴다 | **없음** |
| 4 | 웹이 `published` 를 읽는다 | **자동** — `lib/data.ts` 의 `dataSource()` 가 회사 폴더가 생기면 그쪽으로 넘어갑니다 |

4번만 자동입니다. 1~3번이 채워지기 전까지 화면의 경험 연결은 `fixtures` 에
손으로 적은 값이고, `✓ 내 경험과 겹침` 표시도 그 값으로 붙습니다.

**확인이 필요한 것**: 3번을 누가 언제 만드는지. 이것이 없으면 1·2번을
끝내도 화면에 닿지 않습니다.

다음 데이터는 이 저장소에 저장하지 않습니다.

- 기술 블로그와 채용 공고의 본문 전체
- 사용자가 입력한 경험 값
- GitHub README 원문
- API 키와 개인정보
