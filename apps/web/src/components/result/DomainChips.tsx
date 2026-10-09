import type { Analysis } from "@/types/data";
import { Chip, ChipCount } from "@/components/ui/Chip";

/**
 * 이 조직이 반복해서 다루는 영역. 건수는 파이프라인이 센 값을 그대로 씁니다 —
 * 화면에서 다시 계산하지 않습니다.
 *
 * 영역마다 다른 색을 주지 않습니다. 어느 영역인지는 적힌 이름이 이미 말하고
 * 있고, 목록은 근거가 많은 순서라 순서가 무게를 대신합니다. 색을 얹으면 같은
 * 정보를 한 번 더 칠하면서 상태색(3단계 배지)과 체계가 갈립니다.
 *
 * 색만으로 출처를 구분하지 않습니다. "블로그 5" 처럼 늘 글자를 함께 씁니다.
 *
 * **공고 건수(`counts.job`)는 그리지 않습니다.** 한동안 `· 공고 N건` 을 함께
 * 적었는데, 그 숫자가 Area×공고 매칭에서 그대로 나온 값입니다. 매칭이 영역
 * 이름의 토큰이 공고 텍스트에 있는지로만 붙어서, 건수가 클수록 그 영역과
 * 상관없는 공고를 센 것입니다 — 업스테이지 30건은 사실상 그 회사 공고
 * 전부였고, 토스 백엔드 9건에는 백엔드 공고가 하나도 없었습니다.
 *
 * 제목 목록을 함께 뺐기 때문에(#236) 읽는 사람이 그 숫자를 확인할 방법도
 * 없습니다. 틀렸는지 볼 수 없는 숫자를 근거처럼 적어 두면, 근거를 붙인 것이
 * 오히려 신뢰를 깎습니다. 매칭을 고치면 그때 다시 켭니다.
 *
 * 데이터는 그대로 둡니다 — `counts.job` 과 `ev-job-` 근거는 게시본에 남아
 * 있고, 둘이 어긋나지 않는지는 `analysis_validation` 이 계속 지킵니다.
 */
export function DomainChips({ domains }: { domains: Analysis["domains"] }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {domains.map((domain) => (
        <li key={domain.id}>
          <Chip>
            {domain.label}
            <ChipCount>블로그 {domain.counts.blog}건</ChipCount>
          </Chip>
        </li>
      ))}
    </ul>
  );
}
