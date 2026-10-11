"""GPT 근거 정확도 비교(#248)에 붙여넣을 프롬프트를 표본 조합마다 만든다.

우리 시스템이 받은 것과 같은 입력(회사 · 기술 블로그 주소 · 직무 · 기간)만
주고, 같은 일(영역 3~5개 + 근거 글)을 시킨다. 근거마다 한 문장 요약을
받아 우리 쪽 engineering_focus 와 같은 단위로 grounding.is_grounded() 에
넣는다.

  python pipeline/experiments/chat_evidence_comparison/build_prompts.py

출력: data/work/chat_evidence_comparison/prompts/<company>__<job>.md (로컬 전용)
"""

import json
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[3]
HERE = Path(__file__).resolve().parent
PUBLISHED_DIR = PROJECT_ROOT / "data" / "published"
SELECTED_PATH = (
    PROJECT_ROOT / "data" / "research" / "tech_blog_company_role_census" / "selected_companies.json"
)
OUT_DIR = PROJECT_ROOT / "data" / "work" / "chat_evidence_comparison" / "prompts"

PROMPT = """\
아래 회사의 기술 블로그를 웹 검색으로 직접 찾아 읽고, 이 회사의 **{job_name}** 엔지니어들이 실제로 다루는 엔지니어링 영역을 정리해 주세요.

- 회사: {company_name}
- 기술 블로그: {blog_url}
- 기간: {date_from} ~ {date_to} 에 게시된 글만

## 할 일

1. 엔지니어링 영역 3~5개를 뽑습니다. 영역 이름은 한국어 한 줄로 씁니다.
2. 영역마다 근거가 되는 이 회사 기술 블로그 글을 1~5개 답니다.
3. 근거 글마다 아래를 적습니다.
   - `url`: 실제로 열어 본 글의 정확한 주소
   - `title`: 글 제목 그대로
   - `published_at`: 게시일 (YYYY-MM-DD)
   - `summary`: 이 글이 다룬 엔지니어링 내용 한 문장 (한국어)
   - `quote`: 글 본문에서 그대로 복사한 1~2문장 (번역 · 요약 금지)

## 규칙

- 실제로 열어서 내용을 확인한 글만 적습니다. 확인하지 못한 값은 지어내지 말고 `null` 로 둡니다.
- 기간 밖의 글, 이 회사 블로그가 아닌 글은 넣지 않습니다.

## 출력

설명 없이 아래 형식의 JSON 하나만 출력합니다.

```json
{{
  "company": "{company_name}",
  "job": "{job_name}",
  "areas": [
    {{
      "label": "영역 이름",
      "evidence": [
        {{"url": "", "title": "", "published_at": "", "summary": "", "quote": ""}}
      ]
    }}
  ]
}}
```
"""


def main() -> None:
    samples = json.loads((HERE / "samples.json").read_text())["samples"]
    blog_urls = {
        c["name"]: c["blog_url"] for c in json.loads(SELECTED_PATH.read_text())["companies"]
    }
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    for sample in samples:
        combo = json.loads(
            (PUBLISHED_DIR / sample["company"] / f"{sample['job']}.json").read_text()
        )
        company_name = combo["company"]["name"]
        prompt = PROMPT.format(
            company_name=company_name,
            blog_url=blog_urls[company_name],
            job_name=combo["job"]["name"],
            date_from=combo["window"]["from"],
            date_to=combo["window"]["to"],
        )
        out_path = OUT_DIR / f"{sample['company']}__{sample['job']}.md"
        out_path.write_text(prompt)
        print(out_path.relative_to(PROJECT_ROOT))


if __name__ == "__main__":
    main()
