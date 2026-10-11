import type { ReactNode } from "react";
import type { Analysis } from "@/types/data";
import { Chip } from "@/components/ui/Chip";

/**
 * 이 조직이 반복해서 다루는 영역.
 *
 * 영역마다 다른 색을 주지 않습니다. 어느 영역인지는 적힌 이름이 이미 말하고
 * 있고, 목록은 근거가 많은 순서라 순서가 무게를 대신합니다. 색을 얹으면 같은
 * 정보를 한 번 더 칠하면서 상태색(3단계 배지)과 체계가 갈립니다.
 *
 * **건수(`· 블로그 N건`)는 그리지 않습니다(#293).** 제목 아래 바로 붙는
 * 자리로 옮기면서 뺐습니다 — 칩이 제목과 한 줄처럼 붙는 자리에서는 숫자가
 * 영역 이름보다 먼저 눈에 들어와 "몇 건짜리인가" 로 읽혔습니다. 이 칩이
 * 무엇인지는 옆의 `InfoHint` 설명이 맡습니다.
 *
 * **공고 건수(`counts.job`)도 그리지 않습니다.** 한동안 `· 공고 N건` 을 함께
 * 적었는데, 그 숫자가 Area×공고 매칭에서 그대로 나온 값입니다. 매칭이 영역
 * 이름의 토큰이 공고 텍스트에 있는지로만 붙어서, 건수가 클수록 그 영역과
 * 상관없는 공고를 센 것입니다 — 업스테이지 30건은 사실상 그 회사 공고
 * 전부였고, 토스 백엔드 9건에는 백엔드 공고가 하나도 없었습니다.
 *
 * 제목 목록을 함께 뺐기 때문에(#236) 읽는 사람이 그 숫자를 확인할 방법도
 * 없습니다. 틀렸는지 볼 수 없는 숫자를 근거처럼 적어 두면, 근거를 붙인 것이
 * 오히려 신뢰를 깎습니다. 매칭을 고치면 그때 다시 켭니다.
 *
 * 데이터에서도 뺐습니다(#281) — 채용 공고는 분석 출처가 아니라는 팀 결정으로
 * 게시본에 `counts.job` 과 `ev-job-` 근거가 없습니다.
 *
 * `after` 는 이 줄 끝에 붙는 `InfoHint` 같은 요소입니다. 바깥에 별도
 * flex 로 얹지 않고 **같은 `<ul>` 의 마지막 항목**으로 넣습니다 — 영역이
 * 많아 칩이 줄바꿈되면(`flex-wrap`), 바깥 flex 는 줄바꿈된 덩어리 전체
 * 높이를 기준으로 가운데 정렬해 아이콘이 엉뚱한 높이에 뜹니다. 같은
 * 목록의 항목이면 줄바꿈된 줄마다 그 줄 안에서만 정렬됩니다.
 */
export function DomainChips({
  domains,
  after,
}: {
  domains: Analysis["domains"];
  after?: ReactNode;
}) {
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {domains.map((domain) => (
        <li key={domain.id}>
          <Chip>{domain.label}</Chip>
        </li>
      ))}
      {after && <li className="flex items-center">{after}</li>}
    </ul>
  );
}
