import { CommandLine } from "@/components/ui/CommandLine";
import { CareersLink } from "@/components/result/CareersLink";

/**
 * 회사·직무 제목과, 그 옆에 붙는 채용 페이지 링크.
 *
 * 링크는 전에 영역 칩 줄 아래에 있었습니다. 칩이 `공고 N건` 을 말하던 때는
 * 그 숫자를 읽은 자리에서 바로 이어졌지만, 건수를 뺀 뒤로(#237) 칩 아래에
 * 둘 까닭이 없어졌습니다. 링크는 직무·영역과 무관하게 **회사** 채용 목록
 * 전체로 가니, 회사 이름이 적힌 제목 옆이 그 말에 맞는 자리입니다(#294).
 *
 * 한 줄에 두고 `flex-wrap` 으로 엽니다. 넓은 화면에서는 제목 옆에 서고, 좁은
 * 화면에서 자리가 모자라면 제목 아래로 내려갑니다 — 가로로 넘치지 않습니다.
 * `items-baseline` 이라 글자 크기가 크게 달라도 제목 첫 줄의 글자선에 맞춰
 * 앉습니다.
 *
 * 주소가 없는 회사에서는 `CareersLink` 가 스스로 아무것도 그리지 않으므로
 * 제목만 남습니다. 결과가 있는 화면, `CollectingResult`, `/me` 가 이
 * 컴포넌트를 함께 써서 세 갈래의 링크 자리가 어긋나지 않습니다.
 *
 * `/me` 는 명령 끝에 `--me` 를 붙이고(`flag`), 제목 아래에 그 화면이 무엇을
 * 하는지 한 줄을 답니다(`description`). 같은 회사×직무를 경험 기준으로 다시 본
 * 화면이라, 제목은 같고 명령과 한 줄만 다릅니다.
 */
export function ResultTitle({
  company,
  role,
  companyName,
  jobName,
  careersUrl,
  flag,
  description,
}: {
  company: string;
  role: string;
  companyName: string;
  jobName: string;
  careersUrl?: string;
  /** 명령 끝에 붙는 옵션. `/me` 의 `--me` 입니다. */
  flag?: string;
  /** 제목 아래 한 줄. 결과 화면에는 없습니다. */
  description?: string;
}) {
  return (
    <div className="flex max-w-3xl flex-col gap-3">
      <CommandLine>
        analyze {company}/{role}
        {flag && ` ${flag}`}
      </CommandLine>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
        <h1 className="min-w-0 text-display font-semibold text-balance">
          {companyName} {jobName}
        </h1>
        <CareersLink href={careersUrl} companyName={companyName} />
      </div>
      {description && (
        <p className="text-body text-pretty text-ink-soft">{description}</p>
      )}
    </div>
  );
}
