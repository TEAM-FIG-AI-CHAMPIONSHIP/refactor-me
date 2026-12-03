"use client";

import { Fragment } from "react";
import type { MergedCandidate } from "@/lib/repository-analysis/merge";
import {
  evidenceLink,
  primaryEvidence,
} from "@/lib/repository-analysis/evidence-link";
import { cardStyle } from "@/components/ui/Card";
import {
  EVIDENCE_GROUP_ORDER,
  evidenceGroup,
} from "@/lib/repository-analysis/evidence-badge";
import { plainStatement } from "@/lib/repository-analysis/statement";
import { CheckMark } from "@/components/ui/CheckMark";
import { GithubMark } from "@/components/ui/GithubMark";
import { ExternalIcon } from "@/components/ui/icons";
import { shortRepositoryNames } from "@/lib/repo-keywords";

/**
 * 카드에 적을 저장소 이름. 저장소가 둘 이상일 때만 만듭니다.
 *
 * 저장소를 여럿 넣으면 카드만 봐서는 어느 저장소에서 나온 경험인지 알 수
 * 없습니다. 질문이 "MeetingProfileServiceTest 를 직접 작성하셨나요?" 처럼
 * 파일을 짚는데, 어느 저장소의 파일인지 모르면 답하기 어렵습니다. 하나뿐이면
 * 뻔해서 적지 않습니다.
 *
 * 이름을 줄이는 규칙은 `shortRepositoryNames` 에 있습니다 — 결과 화면의
 * `내 경험` 도 같은 규칙을 씁니다.
 *
 * 주소는 입력칸이 아니라 **근거의** `repositoryUrl` 에서 셉니다. 입력칸
 * 주소는 사람이 친 그대로라 대소문자나 끝의 `/` 가 달라, 근거와 짝지어지지
 * 않을 수 있습니다. 근거 주소는 서버가 한 가지 모양으로 붙입니다.
 */
function repositoryNames(
  candidates: MergedCandidate[],
): Map<string, string> | null {
  const urls = [
    ...new Set(
      candidates.flatMap((c) => c.evidence.map((e) => e.repositoryUrl)),
    ),
  ];
  return urls.length < 2 ? null : shortRepositoryNames(urls);
}

/**
 * 저장소에서 찾은 경험 후보를 사용자에게 **묻는** 칸.
 *
 * GitHub 저장소 화면에서 분석 결과로 바로 보여 줍니다. 전에는 다음 단계인
 * 경험 입력 화면 맨 위에 있었는데, 그러면 분석 화면에는 언어 칩만 남아
 * 분석해서 무엇을 찾았는지 보이지 않았습니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 설계 §5.1 이 정한 것은 한 줄입니다 — **판정 결과는 매칭 데이터가 아니라
 * 확인을 요청할 후보입니다.** 그래서 여기서 체크하기 전에는 어떤 후보도
 * 경험으로 세지 않습니다. 미리 체크해 두지 않는 것이 이 칸의 전부입니다.
 *
 * 전에는 경험 입력 화면의 카탈로그 목록에도 `GitHub 제안` 배지가 있었습니다. 저장소
 * **키워드**로 고른 것이라 근거가 "package.json 에 next 가 있었다" 수준인데
 * 미리 체크까지 됐습니다. §6 이 기각한 방식이고 §5.1 과도 어긋나서, 이 칸이
 * 생기면서 지웠습니다. 여기는 모델이 **코드 줄을 짚어** 낸 것이라 물어볼
 * 문장과 볼 자리가 같이 옵니다.
 *
 * 근거를 링크로 여는 이유 — "이 부분을 직접 만드셨나요?" 라고 물으면서 어느
 * 부분인지 안 보여 주면 물어본 것이 아닙니다. F04 가 근거 타임라인에 요구한
 * 것과 같은 기준입니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function CandidateConfirm({
  candidates,
  checkedIds,
  onToggle,
  notice,
}: {
  candidates: MergedCandidate[];
  /** 지금 경험으로 골라져 있는 id. 카탈로그에서 직접 고른 것도 들어옵니다. */
  checkedIds: Set<string>;
  onToggle: (experienceId: string) => void;
  /**
   * 카드를 고르기 전에 알아야 할 말 한 줄. 머리말 바로 아래에 둡니다.
   * GitHub 아이디 없이 분석한 후보에 팀원 코드가 섞였을 수 있다고 알릴 때
   * 씁니다(#379 리뷰).
   */
  notice?: string;
}) {
  if (candidates.length === 0) return null;

  const confirmed = candidates.filter((c) =>
    checkedIds.has(c.experienceId),
  ).length;
  const names = repositoryNames(candidates);

  return (
    <section className="flex flex-col gap-7">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2.5">
          <h2 className="text-h3 font-semibold sm:text-[1.125rem]">
            저장소에서 찾은 것
          </h2>
          {/* 개수는 두 묶음을 합친 전체입니다. 묶음마다 따로 세면 "몇 개를 더
              골라야 하는지" 를 두 번 더해야 하는데, 다음 화면으로 넘어가는
              조건은 전체 하나입니다. */}
          {/* 한글은 본문 글꼴입니다. 줄 전체를 고정폭으로 두면 한글 자간이
              벌어져서, 바로 위 `# 공개 저장소는 3개까지 넣을 수 있어요 · 1/3`
              (`RepositoryForm`)과 같은 줄인데 글자 사이가 달라 보입니다.
              고정폭은 수에만 겁니다 — 고른 개수가 늘어도 줄 길이가 안 흔들립니다. */}
          <p className="text-body-sm text-ink-muted">
            맞는 것만 골라 주세요 ·{" "}
            <span className="font-mono tabular-nums">
              {confirmed}/{candidates.length}
            </span>
          </p>
        </div>
        {/* 카드보다 먼저 읽혀야 해서 머리말에 붙여 둡니다. 묶음 사이 간격(`gap-7`)
            아래에 두면 첫 묶음의 설명처럼 보입니다. 오류가 아니라 고를 때 감안할
            말이라 경고 색 대신 본문 색입니다. */}
        {notice && (
          <p className="text-body-sm break-keep text-ink">{notice}</p>
        )}
      </div>

      {/* 근거 등급마다 한 묶음입니다(#330). 전에는 카드마다 같은 배지를 달아
          여덟 장이 같은 말을 여덟 번 했습니다. 묶음 머리말이 한 번 말하면
          카드에는 질문과 설명만 남습니다.

          한쪽이 비면 그 묶음은 통째로 빼 둡니다 — 여기는 묶음이 "자리를
          지켜야 하는" 칸이 아니라 **있는 것만 담는 서랍**이라, 빈 머리말을
          남기면 찾은 것이 없다는 말을 두 번 하게 됩니다. */}
      {EVIDENCE_GROUP_ORDER.flatMap((level) => {
        const inGroup = candidates.filter((c) => c.evidenceLevel === level);
        if (inGroup.length === 0) return [];
        const group = evidenceGroup(level);
        return [
          <div key={level} className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1">
              <h3 className="text-body font-semibold">{group.label}</h3>
              <p className="text-body-sm break-keep text-ink-soft">
                {group.description}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {inGroup.map((candidate) => (
                <CandidateCard
                  key={candidate.experienceId}
                  candidate={candidate}
                  names={names}
                  checked={checkedIds.has(candidate.experienceId)}
                  onToggle={() => onToggle(candidate.experienceId)}
                />
              ))}
            </div>
          </div>,
        ];
      })}
    </section>
  );
}

function CandidateCard({
  candidate,
  names,
  checked,
  onToggle,
}: {
  candidate: MergedCandidate;
  /** 근거 주소 → 적을 저장소 이름. 저장소가 하나뿐이면 `null` 입니다. */
  names: Map<string, string> | null;
  checked: boolean;
  onToggle: () => void;
}) {
  const { statement, confirmationQuestion, evidence } = candidate;

  /* 링크는 저장소마다 하나입니다. 저장소가 하나면 그 하나가 `근거 보기` 이고,
     여럿이면 저장소 이름이 곧 그 저장소의 근거로 가는 링크입니다. 순서는
     근거가 온 순서(= 입력칸 순서)를 따릅니다. */
  const links = [...new Set(evidence.map((e) => e.repositoryUrl))].flatMap(
    (url) => {
      const primary = primaryEvidence(
        evidence.filter((e) => e.repositoryUrl === url),
      );
      return primary
        ? [{ url, name: names?.get(url), href: evidenceLink(primary) }]
        : [];
    },
  );

  return (
    /* 카드 전체가 `<label>` 이고 `action` 입니다(#218). 카드 어디를 눌러도
       고르고, hover 도 카드 전체에 걸립니다 — 다음 화면의 카탈로그 카드
       (`CheckboxCard`)와 같은 동작입니다. 여기서 고른 것이 바로 그 목록에서
       켜지므로, 한쪽만 체크 네모에서만 반응하면 서로 다른 종류의 선택으로
       보입니다.

       전에는 안의 근거 링크가 체크를 뒤집을까 봐 label 을 좁혔습니다. 하지만
       label 안의 `<a>` 는 그 링크 자체가 눌린 것이라 label 이 동작하지 않습니다
       (HTML 명세). 그래서 링크를 눌러도 체크는 그대로이고, 링크 밖은 어디든
       체크를 뒤집습니다. */
    <label
      className={cardStyle("action", {
        selected: checked,
        className:
          "group relative flex h-full cursor-pointer flex-col gap-3 p-4 pr-10",
      })}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={onToggle}
        className="sr-only"
      />
      <div className="flex flex-col gap-2">
        {/* `CheckboxCard` 와 같은 자리·같은 모양입니다. 여기서 고른 것이 다음
            화면 목록에서 켜지므로 고른 표시가 다르면 다른 종류의 선택으로 보입니다.
            그래서 모양을 여기서 정하지 않고 `CheckMark` 를 같이 씁니다. */}
        <CheckMark checked={checked} />

        {/* 근거 등급 배지는 묶음 머리말로 옮겼습니다(#330). 카드에는 물어볼
            질문과 모델이 주장한 내용만 남습니다. */}
        <span className="text-h3 font-semibold text-pretty">
          {confirmationQuestion}
        </span>

        {/* 모델이 주장한 내용. 질문만 있으면 무엇을 묻는지 알 수 없고, 주장만
            있으면 단정이 됩니다. 둘을 같이 둡니다. */}
        <span className="text-body-sm break-keep text-pretty text-ink-soft">
          {/* 모델이 쓴 문장이라 `~했습니다.` 와 `~했다` 가 섞여 나옵니다.
              한 말투로 맞춰 보여 줍니다(`plainStatement`). */}
          {plainStatement(statement)}
        </span>
      </div>

      {/* 근거 파일 경로는 화면에 적지 않습니다.
          자바처럼 패키지가 깊은 저장소는 한 줄이
          `backend/src/main/java/withoutc/chongchong/assignment/service/AssignmentService.java:1-55`
          입니다. 683px 라 554px 짜리 카드를 146px 넘겼습니다 — flex 항목의
          `min-width: auto` 때문에 좁혀지지도 않습니다(경로에 공백이 없어
          최소 너비가 문자열 전체입니다).

          줄이거나 접어서 넣을 수도 있었지만, 이 카드에서 사람이 답하는 것은
          "이거 직접 만드셨나요?" 하나입니다. 경로는 그 판단에 쓰이지 않으면서
          카드에서 가장 눈에 띄는 자리를 차지하고 있었습니다. */}
      {/* 링크 하나가 한 곳을 엽니다. 전에는 `근거 보기 · 모두 2곳` 이었는데,
          링크는 그중 한 곳만 열어 나머지는 볼 길이 없었고, 저장소가 둘이면
          질문과 다른 저장소의 코드가 열리기도 했습니다 — `primaryEvidence` 는
          줄 범위가 정확한 근거를 먼저 고를 뿐 저장소는 보지 않습니다.

          개수는 적지 않습니다. 한 저장소 안에 근거가 여럿이어도 대표 한 곳만
          여는데, 숫자를 남기면 같은 어긋남이 다시 생깁니다. 근거가 얼마나
          확실한지는 위 배지가 말합니다.

          저장소 이름에는 위 입력칸과 같은 마크를 달아 어느 칸의 저장소인지
          바로 짝지어지게 합니다. */}
      {links.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-caption text-ink-soft">
          {links.map((link, index) => (
            <Fragment key={link.url}>
              {index > 0 && <span aria-hidden="true">·</span>}
              <a
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-w-0 items-center gap-1.5 underline decoration-line-strong underline-offset-2 hover:text-ink"
              >
                {link.name ? (
                  <>
                    {/* 저장소가 여럿이면 마크가 **어느 저장소인지**를 짝지어
                        줍니다. 위 입력칸과 같은 마크라 눈으로 이어집니다.
                        바깥 링크 아이콘을 더하면 작은 그림이 둘이 됩니다. */}
                    <GithubMark size={12} />
                    <span className="sr-only">근거 보기: </span>
                    <span className="font-mono break-all">{link.name}</span>
                  </>
                ) : (
                  <>
                    {/* 저장소가 하나면 이름이 없어 글자만 남습니다. 그러면 이
                        줄이 새 탭에서 GitHub 를 연다는 것이 안 보입니다 —
                        결과 화면의 블로그 글 링크와 같은 아이콘을 답니다
                        (`SuggestionCards`, #330). 글자가 네 글자라 아이콘을
                        왼쪽에 둬야 줄 머리가 맞습니다. */}
                    <ExternalIcon
                      size={13}
                      strokeWidth={1.5}
                      className="shrink-0"
                    />
                    근거 보기
                  </>
                )}
              </a>
            </Fragment>
          ))}
        </div>
      )}
    </label>
  );
}
