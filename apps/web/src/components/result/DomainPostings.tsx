import type { Analysis, Evidence } from "@/types/data";
import { domainPostingsView } from "@/lib/domain-postings";
import { ChevronDownIcon, ExternalIcon } from "@/components/ui/icons";

/**
 * 영역별 채용 공고. 영역 칩 아래에 접어 둡니다.
 *
 * 칩은 `공고 N건` 이라는 숫자만 말합니다. 그 N 이 어느 공고인지 확인할 길이
 * 없어서, 제목을 여기 펼칩니다.
 *
 * ── 왜 제목마다 링크를 걸지 않는가 ──────────────────────────────────────
 *
 * 공고는 내려가는데 게시본은 정적으로 한 번 만들어 둡니다. 개별 공고 주소를
 * 박아 두면 시간이 갈수록 죽은 링크만 남습니다 — 수집 닷새 만에 마감일을
 * 아는 57건 중 5건이 이미 만료됐고, 나머지 310건은 마감일이 없어 만료 판정
 * 자체가 안 됩니다. 근거를 눌렀는데 404 가 뜨면 근거를 붙인 게 오히려
 * 신뢰를 깎습니다 (#210).
 *
 * 그래서 제목은 **글자로만** 보여 주고, 링크는 목록 끝에 **회사 채용 페이지**
 * 하나만 겁니다. 채용 페이지는 안 썩고, 거기서 지금 열린 공고를 봅니다.
 * 공고 근거의 `url` 은 전부 같은 채용 페이지라, 제목마다 걸면 같은 주소가
 * N번 반복되기도 합니다.
 *
 * 영역마다 제목을 몇 개만 펼칩니다. 매칭이 거칠어 한 영역에 수십~백 건이
 * 걸리는데(메가존 한 영역에 143건), 전부 펼치면 페이지가 공고 제목으로
 * 뒤덮여 정작 제안이 안 보입니다. 나머지는 채용 페이지에서 봅니다.
 *
 * 수집 날짜를 함께 적습니다. 이 목록이 말하는 것은 "그날 이런 공고가 있었다"
 * 까지이고, 지금 열려 있다고는 말하지 않습니다.
 *
 * 블로그 근거와 섞지 않습니다 — 블로그는 회사가 쓴 글이고 공고는 사람을
 * 뽑는 글이라, 한 목록에 두면 무엇을 읽고 있는지 흐려집니다.
 */
export function DomainPostings({
  domains,
  evidence,
}: {
  domains: Analysis["domains"];
  evidence: Record<string, Evidence>;
}) {
  const view = domainPostingsView(domains, evidence);
  if (!view) return null;

  return (
    <details className="group/jobs border-t border-line pt-3">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 font-mono text-meta text-ink-muted transition-colors hover:text-ink">
        채용 공고 {view.total}건 · JOB
        {view.collectedAt && ` · ${view.collectedAt} 기준`}
        <ChevronDownIcon
          size={13}
          className="transition-transform group-open/jobs:rotate-180"
        />
      </summary>

      <div className="mt-3 flex flex-col gap-3.5">
        {view.groups.map((group) => (
          <section key={group.id} className="flex flex-col gap-1.5">
            <h3 className="font-mono text-meta text-ink-soft">{group.label}</h3>
            <ul className="flex flex-col gap-1">
              {group.postings.map((posting) => (
                <li key={posting.id} className="text-caption text-ink">
                  {posting.title}
                </li>
              ))}
              {group.hidden > 0 && (
                <li className="text-caption text-ink-soft">
                  외 {group.hidden}건
                </li>
              )}
            </ul>
          </section>
        ))}

        <a
          href={view.careersUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-start gap-1.5 self-start text-caption"
        >
          채용 페이지에서 지금 열린 공고 보기
          <ExternalIcon size={12} strokeWidth={1.5} className="mt-1 shrink-0" />
        </a>
      </div>
    </details>
  );
}
