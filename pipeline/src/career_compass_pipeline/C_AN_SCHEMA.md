# C안 생성기 출력 스키마

생성 담당(#124)이 회사×직무 112장(또는 있는 만큼)을 만들 때 **각 장이
정확히 이 모양이어야** `analysis_converter.py`가 추측 없이 변환할 수
있습니다. 입력은 `c_an_input_packs/{company}/{job}.json` (작업 A 출력)
한 장입니다.

파일 단위 = 회사×직무 1장. `data/work/c_an_outputs/{company}/{job}.json`
같은 곳에 두면 됩니다 (경로는 자유, gitignored).

## 최상위 구조

```json
{
  "company": { "slug": "oliveyoung", "name": "CJ올리브영" },
  "job": { "slug": "backend", "name": "서버·백엔드" },
  "suggestions": {
    "new": [ /* NewSuggestionDraft, 2~3개 */ ],
    "deepen": [ /* DeepenSuggestionDraft, 3개 이상 */ ]
  }
}
```

`company`/`job`은 입력 팩의 값을 그대로 돌려주면 됩니다 (변환기가
검산용으로 씁니다).

## NewSuggestionDraft

```json
{
  "title": "재고가 0이 되는 순간을 이벤트로 퍼뜨려 보기",
  "body": "재고 테이블이 바뀌면 그 사실을 이벤트로 흘려보내고 ...",
  "steps": [
    "재고 테이블이 바뀌면 그 사실을 이벤트로 흘려보내기",
    "목록·검색·상세가 각자 이벤트를 받아 품절 표시를 갱신하게 만들기",
    "어디까지 늦어도 괜찮은지 정하고 그 기준을 README에 적기"
  ],
  "domainId": "socar-01",
  "coversItemIds": ["async-queue"],
  "evidence": [
    { "article_id": "40ca85f39b5dc7ec", "quote": "그래서 이런 로직은 아래와 같이 객체로 분리하였습니다." }
  ]
}
```

| 필드 | 필수 | 설명 |
|---|---|---|
| `title` | ✅ | 화면 `NewSuggestion.title` 그대로 |
| `body` | ✅ | 화면 `NewSuggestion.body` 그대로 |
| `steps` | ✅ | 문자열 배열. 최소 1개. 화면 `steps[]` 그대로 |
| `domainId` | ✅ | **입력 팩 Area의 `id`** (예: `"socar-01"`). `dom-` 접두사는 붙이지 마세요 — 변환기가 붙입니다 |
| `coversItemIds` | 1차엔 생략 가능 | `data/experience.json` item id 배열. **1차(이슈 #134 결정)엔 채우지 않아도 됩니다** — 빈 배열이면 변환기가 그대로 통과시킵니다(안 드롭). 경험 id 연결은 후속 단계(#134 7-②) |
| `evidence` | ✅ | `{article_id, quote}` 배열. `article_id`는 입력 팩 해당 Area `evidence[].article_id` 중 하나. `quote`는 그 article의 `engineering_focus`(또는 원문)에 실제로 있는 구절 |

## DeepenSuggestionDraft

```json
{
  "from": "쇼핑몰 주문 API를 만들었다면",
  "to": "결제와 재고가 따로 놀 때 되돌리는 데까지",
  "body": "결제는 됐는데 재고 차감이 실패한 상황을 일부러 만들어 두고 ...",
  "steps": ["...", "...", "..."],
  "domainId": "socar-03",
  "fromItemIds": ["http-contract", "data-model"],
  "evidence": [
    { "article_id": "...", "quote": "..." }
  ]
}
```

`title` 하나만 내지 마세요 — `from`/`to` 두 필드가 **둘 다 필수**입니다
(화면 심화 카드가 이 둘을 그대로 렌더링합니다). 일반론적인 `title`만
받으면 변환기가 임의로 쪼개야 해서 품질이 나빠집니다.

| 필드 | 필수 | 설명 |
|---|---|---|
| `from` | ✅ | "무엇을 해봤다면" |
| `to` | ✅ | "그 다음 어디까지" |
| `body` | ✅ | |
| `steps` | ✅ | |
| `domainId` | ✅ | NewSuggestionDraft와 동일 규칙 |
| `fromItemIds` | 1차엔 생략 가능 | `data/experience.json` item id 배열. `coversItemIds`와 동일 규칙 — 1차엔 빈 배열로 둬도 됩니다 |
| `evidence` | ✅ | NewSuggestionDraft와 동일 |

## 변환기가 대신 처리하는 것 (생성기가 신경 쓰지 않아도 됨)

- `id`: 변환기가 `sg-{slug}` 형태로 결정적으로 부여합니다.
- `domainId`의 `dom-` 접두사, `evidenceIds`의 `ev-` 접두사.
- quote 근거 검증(article_id 존재 + engineering_focus/원문 겹침) — 통과 못 한
  근거는 변환기가 지웁니다. 근거가 0개가 된 제안은 드롭됩니다.
- `coversItemIds`/`fromItemIds` 검증·드롭은 **1차엔 하지 않습니다**
  (`link_experience=False`가 기본값). 카탈로그 대조 후 무효 id 제거·
  0개면 드롭하는 동작은 경험 연결 단계(#134 7-②)가 착수되면 켭니다.
- 게시 여부 판단(게이트) — 스키마와 무관하게 결정적 규칙으로 처리합니다.

## 지켜야 하는 것

- `domainId`는 **입력 팩에 실제로 있는 Area id**만 쓰세요. 없는 id를
  적으면 변환기가 참조 무결성 검증에서 그 제안을 통째로 걸러냅니다.
- `evidence[].article_id`도 **입력 팩 해당 Area의 evidence 목록에 있는
  것만** 쓰세요. 다른 Area나 다른 회사 article_id를 쓰면 "unknown
  article_id"로 삭제됩니다.
- `quote`는 일반론이 아니라 그 article 고유의 구절이어야 합니다 (기능명세
  F-03: "다른 회사에도 그대로 적용되는 일반론은 배제"). 회사·Area 고유
  용어를 최소 1개 포함하세요.
- 입력 팩에 `proposals`가 있는 Area는 그것을 재료로 다듬어 쓰고,
  없는 Area는 `evidence[].engineering_focus`만 보고 새로 만드세요 — 팩에
  proposals가 없다고 그 Area를 건너뛰지 마세요.
- 개수: 신규 2~3개, 심화 3개 이상을 목표로 하세요 (검증 단계에서 일부가
  지워져도 게시 최소 기준 — 신규 1개, 블로그 근거 2편 — 을 넘기기
  위함입니다). 정확히 이 개수를 강제하지는 않습니다.
