"use client";

import { useState } from "react";
import { issueUrl, parseRepo, type IssueDraft } from "@/lib/github-issue";
import { ExternalIcon, CloseIcon } from "@/components/ui/icons";
import { GithubMark } from "@/components/ui/GithubMark";
import { cardStyle } from "@/components/ui/Card";
import { RepoField } from "@/components/ui/RepoField";
import { Button } from "@/components/ui/Button";

/**
 * 제안 하나를 GitHub 이슈 작성 화면으로 넘깁니다.
 *
 * md 복사는 붙여 넣을 곳을 사람이 정해야 해서 행동 직전에서 멈춥니다. 이슈는
 * 개발자가 실제로 일하는 자리라 한 번에 닿습니다. 인증도 API 도 없이 주소
 * 하나이고, 담기 바구니를 읽지도 쓰지도 않습니다.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 저장소를 **대신 고르지 않습니다.**
 *
 * 처음에는 경험 입력에 적힌 저장소 중 첫 번째를 모든 카드에 자동으로 붙였는데,
 * 그건 하면 안 되는 일이었습니다.
 *
 *   · 그 저장소가 이 제안과 관련 있다는 근거가 어디에도 없습니다. 저장소를
 *     읽어 "여기에 이어서 할 수 있는 작업" 을 가려낸 적이 없습니다.
 *   · 저장소가 여럿일 때 첫 번째를 고르는 데 이유가 없습니다.
 *   · 팀·조직 저장소가 섞여 있습니다. 이슈를 열 수 없는 곳으로 보낼 수
 *     있습니다.
 *
 * 그래서 누를 때 묻습니다. 적어 둔 저장소가 있으면 **후보로 보여 주되 고르는
 * 것은 사람**입니다. 우리가 아는 것은 "이 제안이 무엇인지" 까지이고, 어디에
 * 둘지는 그 코드를 아는 사람이 압니다.
 * ─────────────────────────────────────────────────────────────────────────
 */
export function IssueButton({
  repos,
  draft,
}: {
  /** 경험 입력에 적어 둔 저장소. 자동 선택이 아니라 후보로만 씁니다. */
  repos: string[];
  draft: IssueDraft;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");

  /* 중복과 못 읽는 값을 걸러 후보를 만듭니다. */
  const candidates = [...new Set(repos.map(parseRepo).filter(Boolean))] as string[];
  const href = issueUrl(typed, draft);

  function go(repo: string) {
    const url = issueUrl(repo, draft);
    if (url) window.open(url, "_blank", "noreferrer");
  }

  if (!open) {
    return (
      /* 맨 글자 링크가 아니라 테두리가 있는 버튼입니다.
         ─────────────────────────────────────────────────────────────────
         강조색만으로는 라이트 테마에서 읽히지 않았습니다. 이 팔레트의 강조는
         중간 톤 파랑 하나뿐이라 흰 카드 위에서 **주변 글자보다 흐립니다.**

           라이트  주변 체크 항목 ink-soft  7.78:1
                   이슈 링크      accent    5.17:1   ← 33% 낮음, 묻힘
           다크    주변 체크 항목 ink-soft  9.00:1
                   이슈 링크      accent    7.76:1   ← 버팀

         색으로는 고칠 수 없어서(강조색은 하나입니다) 형태로 냅니다.
         `secondary` 는 디자인 시스템이 "부수 동작" 에 정해 둔 것이고, 테두리는
         색과 무관하게 읽힙니다.

         덤으로 줄이 맞습니다. 글자 링크였을 때는 위 체크 항목과 아이콘 크기도
         간격도 달라(16+10 vs 15+6) 5px 어긋나 보였는데, 버튼은 줄에 끼는
         것이 아니라 제 블록을 가지므로 맞출 것이 없습니다.
         ───────────────────────────────────────────────────────────────── */
      <Button
        variant="secondary"
        onClick={() => setOpen(true)}
        className="self-start"
      >
        <GithubMark size={15} />
        GitHub 이슈로 만들기
      </Button>
    );
  }

  return (
    /* 디자인 시스템의 카드를 씁니다(`docs/design-system.md` 카드). 면 일부만
       눌리므로 `static` 입니다 — `action` 을 주면 안 눌리는 자리에서도 "누르면
       골라진다" 고 말하게 됩니다. */
    <div
      /* 파인 바탕(`bg-sunken`)을 겹칩니다. 이 칸은 창 바탕 카드 **안**에
         들어가는데 `static` 은 같은 창 바탕이라 경계가 보이지 않았습니다.
         제품이 이미 쓰는 방식입니다 — 묶음 머리와 "한 걸음" 줄이 같은
         바탕으로 한 겹 안쪽임을 말합니다. */
      className={cardStyle("static", {
        className: "flex w-full flex-col gap-3 bg-sunken p-4",
      })}
    >
      <div className="flex items-start justify-between gap-3">
        {/* 할 일을 적습니다. 무엇을 안 했는지 밝히는 문장은 여기에 두지
            않습니다 — 저장소를 대신 고르지 않는다는 사실은 고르게 하는 것
            자체로 이미 말하고 있습니다. */}
        <p className="text-body-sm break-keep text-ink">
          이 작업을 진행할 저장소를 골라 주세요.
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="닫기"
          className="shrink-0 cursor-pointer text-ink-muted hover:text-ink"
        >
          <CloseIcon size={14} />
        </button>
      </div>

      {candidates.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {candidates.map((repo) => (
            <li key={repo}>
              <Button
                variant="secondary"
                onClick={() => go(repo)}
                className="px-3 py-1.5 text-body-sm"
              >
                {repo}
                <ExternalIcon size={12} strokeWidth={1.5} />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-56 grow">
          <RepoField
            value={typed}
            onChange={setTyped}
            placeholder="owner/repo"
            aria-label="이슈를 만들 저장소"
          />
        </div>
        {/* `primary` 는 한 화면에 하나뿐입니다(`docs/design-system.md` 버튼).
            이 패널은 카드마다 열릴 수 있어 `secondary` 를 씁니다. */}
        <Button
          variant="secondary"
          disabled={!href}
          onClick={() => href && window.open(href, "_blank", "noreferrer")}
          className="px-3 py-2"
        >
          이슈 열기
        </Button>
      </div>
    </div>
  );
}
