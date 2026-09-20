"use client";

import { useState } from "react";
import { issueUrl, parseRepo, type IssueDraft } from "@/lib/github-issue";
import { GithubIcon, ExternalIcon } from "@/components/ui/icons";
import { RepoField } from "@/components/ui/RepoField";
import { Button } from "@/components/ui/Button";

/**
 * 제안 하나를 GitHub 이슈로 바로 엽니다.
 *
 * md 복사는 붙여 넣을 곳을 사용자가 정해야 해서 행동 직전에서 멈춥니다.
 * 이슈는 개발자가 실제로 일하는 자리라 한 번에 닿습니다. 인증도 API 도 없이
 * 주소 하나로 되고, 담기 바구니를 건드리지 않습니다.
 *
 * 저장소를 알 때가 있습니다 — 역매칭 흐름을 거쳐 왔다면 그때 넣은 값이
 * `ExperienceInput.repos` 에 남아 있습니다. 회사 흐름으로 바로 온 사람은
 * GitHub 단계를 지나지 않으므로, 그때만 한 번 물어봅니다.
 */
export function IssueButton({
  repos,
  draft,
}: {
  repos: string[];
  draft: IssueDraft;
}) {
  const known = repos.map(parseRepo).find(Boolean) ?? null;
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");

  const href = issueUrl(known ?? typed, draft);

  if (known) {
    return (
      <a
        href={href ?? "#"}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-body-sm text-ink-soft hover:text-ink"
      >
        <GithubIcon size={15} />
        {known} 에 이슈로 만들기
        <ExternalIcon size={12} strokeWidth={1.5} />
      </a>
    );
  }

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="inline-flex cursor-pointer items-center gap-1.5 text-body-sm text-ink-soft hover:text-ink"
      >
        <GithubIcon size={15} />
        GitHub 이슈로 만들기
      </button>
    );
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-2">
      <RepoField
        value={typed}
        onChange={setTyped}
        placeholder="owner/repo"
        aria-label="이슈를 만들 저장소"
      />
      <Button
        variant="secondary"
        disabled={!href}
        onClick={() => href && window.open(href, "_blank", "noreferrer")}
        className="px-3 py-2"
      >
        이슈 열기
      </Button>
    </div>
  );
}
