import { CardLink } from "@/components/ui/Card";
import { CommandLine } from "@/components/ui/CommandLine";
import { ArrowRightIcon, CheckIcon, PlusIcon } from "@/components/ui/icons";

/**
 * `/me` 맨 아래, 연결 지도(#255)로 가는 입구.
 *
 * 지도는 따로 떨어진 화면이라, 누르기 전에 무엇이 나오는지 짐작이 안 되면
 * 들어가지 않습니다. 그래서 카드 안에 **이 회사 지도의 축소판**을 둡니다 —
 * 세 칸(문제 → 경험 → 프로젝트)과 그 수가, 지도에서 펼쳐질 세 열과 같습니다.
 * 가운데 칸은 지도와 같은 말(✓ 닿는 경험 · + 빈 경험)이라 들어가서도 이어집니다.
 *
 * 한 화면에 하나만 두는 `cta` 카드입니다. 프로젝트를 다 본 뒤의 다음 걸음이
 * 이것 하나라서입니다.
 */
export function MapEntryCard({
  href,
  problems,
  have,
  missing,
  projects,
}: {
  href: string;
  problems: number;
  have: number;
  missing: number;
  projects: number;
}) {
  return (
    <CardLink
      variant="cta"
      href={href}
      className="group flex flex-col gap-5 p-5 sm:p-6"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <CommandLine>refactor map --me</CommandLine>
          <p className="text-h2 font-semibold text-balance">
            이 프로젝트들은 어디서 나왔을까요?
          </p>
          <p className="text-body break-keep text-pretty text-ink-soft">
            회사가 실제로 겪은 문제에서 내 경험을 거쳐 다음 프로젝트까지, 한
            장의 지도로 이어 봤어요
          </p>
        </div>
        {/* 카드 전체가 링크라 버튼처럼 보이는 표시일 뿐입니다 — 링크 안에
            링크를 두지 않습니다. */}
        <span
          aria-hidden="true"
          className="inline-flex min-h-10 shrink-0 items-center gap-2 self-start rounded-btn bg-accent px-4 text-body-sm font-medium text-accent-on transition-colors group-hover:bg-accent-ink"
        >
          지도 보기
          <ArrowRightIcon
            size={14}
            className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
          />
        </span>
      </div>

      {/* 지도 축소판. 화면이 좁으면 세 칸을 위아래로 쌓고 화살표를 아래로
          돌립니다. */}
      <ol className="grid grid-cols-1 items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.3fr)_auto_minmax(0,1fr)] sm:gap-3">
        <MiniNode label="회사가 겪은 문제">
          <Count n={problems} />
        </MiniNode>
        <Connector />
        <MiniNode label="필요한 경험">
          <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="inline-flex items-baseline gap-1">
              <CheckIcon size={13} className="self-center text-accent" />
              <Count n={have} />
              <span className="text-caption text-ink-soft">닿는 경험</span>
            </span>
            <span className="inline-flex items-baseline gap-1">
              <PlusIcon size={13} className="self-center text-ink-soft" />
              <Count n={missing} />
              <span className="text-caption text-ink-soft">빈 경험</span>
            </span>
          </span>
        </MiniNode>
        <Connector />
        <MiniNode label="다음 프로젝트">
          <Count n={projects} />
        </MiniNode>
      </ol>
    </CardLink>
  );
}

function MiniNode({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-1 rounded-card border border-line-strong bg-surface px-3.5 py-2.5">
      <span className="text-caption text-ink-soft">{label}</span>
      {children}
    </li>
  );
}

function Count({ n }: { n: number }) {
  return (
    <span className="font-mono text-h2 leading-none font-semibold tabular-nums text-ink">
      {n}
    </span>
  );
}

/** 칸 사이 화살표. 지도의 선처럼 점선이고, 카드에 올리면 앞으로 조금 나갑니다. */
function Connector() {
  return (
    <li
      aria-hidden="true"
      className="flex items-center justify-center text-accent"
    >
      <span className="flex items-center rotate-90 sm:rotate-0">
        <span className="w-4 border-t border-dashed border-accent sm:w-5" />
        <ArrowRightIcon
          size={14}
          className="-ml-0.5 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </span>
    </li>
  );
}
