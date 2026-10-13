import type { Analysis } from "@/types/data";
import { Chip } from "@/components/ui/Chip";
import { HoverHint } from "@/components/ui/HoverHint";

/**
 * 이 조직이 반복해서 다루는 영역.
 *
 * 영역마다 다른 색을 주지 않습니다. 어느 영역인지는 적힌 이름이 이미 말하고
 * 있고, 목록은 근거가 많은 순서라 순서가 무게를 대신합니다. 색을 얹으면 같은
 * 정보를 한 번 더 칠하면서 상태색(3단계 배지)과 체계가 갈립니다.
 *
 * **건수(`· 블로그 N건`)도, 설명 문구도 그리지 않습니다(#293).** 제목 아래
 * 바로 붙는 자리로 옮기면서 뺐습니다. 설명을 인포 아이콘 호버로 옮겨 보기도
 * 했지만, 회의에서 설명 자체를 없애기로 했습니다 — 칩 이름이 스스로 뭘
 * 말하는지 읽히면 되고, 그걸 뒷받침하는 문장을 또 하나 얹을 필요가 없다는
 * 판단입니다.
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
 * `hint` 를 주면 칩에 올렸을 때 그 설명이 뜹니다(`HoverHint`). 원본 결과
 * 화면은 주지 않고 `/me` 만 줍니다. 영역마다 따로 적힌 설명이 없어 모든 칩이
 * 같은 문장을 띄웁니다 — 칩이 무엇인지에 대한 말이라 어느 칩에서 물어도 답이
 * 같습니다.
 */
export function DomainChips({
  domains,
  hint,
}: {
  domains: Analysis["domains"];
  hint?: string;
}) {
  return (
    <ul className="flex flex-wrap items-center gap-2">
      {domains.map((domain) => (
        <li key={domain.id}>
          {hint ? (
            <HoverHint description={hint}>
              <Chip>{domain.label}</Chip>
            </HoverHint>
          ) : (
            <Chip>{domain.label}</Chip>
          )}
        </li>
      ))}
    </ul>
  );
}
