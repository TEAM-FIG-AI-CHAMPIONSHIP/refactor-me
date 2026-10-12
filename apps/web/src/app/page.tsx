import { ArrowRightIcon } from "@/components/ui/icons";
import { routes } from "@/lib/routes";
import { CardLink } from "@/components/ui/Card";
import { PageWidth } from "@/components/ui/PageWidth";
import { MainLogo } from "@/components/ui/Logo";
import { TerminalWindow } from "@/components/ui/TerminalWindow";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

/**
 * 진입 화면 — 회사와 경험, 두 탐색 경로의 책임만 가집니다.
 *
 * 화면 전체가 창 하나입니다. 다른 화면은 상단 바 아래에 내용이 놓이지만,
 * 여기서는 창이 곧 페이지입니다. 처음 만나는 화면에서 "이건 터미널이다" 를
 * 한 번에 말하는 자리이기 때문입니다.
 *
 * 설명을 제목으로 늘어놓지 않고 주석 두 줄로 줄였습니다. 무엇을 해주는지는
 * 아래 두 카드가 셸 명령으로 말합니다.
 *
 * 상단 바를 두지 않습니다. 로고가 창 안에 큰 글자로 서 있는데 위에 또 작은
 * 로고를 두면 같은 이름이 두 번 보입니다. 테마 전환만 남깁니다.
 */
export default function Home() {
  return (
    <main className="flex min-h-0 grow flex-col py-3 sm:py-5">
      <PageWidth className="flex min-h-0 grow flex-col gap-4">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>

        {/* 창이 남은 높이를 그대로 채웁니다. 높이를 px 로 고정하면 화면이
            조금만 낮아도 진입 화면부터 스크롤이 생깁니다. 첫 화면에서 스크롤을
            보게 하지 않습니다. */}
        <div className="flex min-h-0 grow">
          <TerminalWindow
            title="refactor.me — bash"
            className="flex w-full flex-col motion-safe:animate-[landing-enter_320ms_ease-out_both]"
            bodyClassName="flex grow flex-col items-center justify-center gap-8 px-5 py-10 font-sans sm:gap-14 sm:px-8 sm:py-16"
          >
            <div className="flex flex-col items-center gap-5 text-center">
              <MainLogo />
              {/* 태그라인은 셸 주석입니다. 설명이지 명령이 아니라는 뜻이 형식에
                드러나고, 흔한 마케팅 문장과도 목소리가 달라집니다. */}
              <div className="flex flex-col gap-1 font-mono text-body-sm text-comment">
                <p>
                  # find your next project in the problems companies work on
                </p>
                <p># 회사가 다루는 문제에서 내 다음 프로젝트를 찾습니다.</p>
              </div>
            </div>

            {/* 전에는 이 절의 이름이 aria-label 에만 있어서 화면 낭독기에만
                읽혔습니다. 눈으로 보는 사람에게는 카드 둘이 무슨 갈림길인지
                말해 주는 것이 없었습니다. 진짜 제목으로 올려 두 쪽 모두에게
                같은 말을 합니다 — 고르는 화면이라 질문형입니다. */}
            <section
              aria-labelledby="entry-choice"
              className="flex w-full max-w-4xl flex-col items-center gap-5"
            >
              <h2 id="entry-choice" className="text-h2 font-semibold">
                어떻게 시작할까요?
              </h2>

              <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                <EntryCard
                  href={routes.companies}
                  command="cd ./companies"
                  title="관심 회사가 있다면"
                  body="선택한 회사가 다루는 문제를 기반으로 프로젝트 아이디어를 얻을 수 있어요."
                  action="회사부터 선택하기"
                />
                <EntryCard
                  href={routes.match}
                  command="cat ./my-experience"
                  title="나에게 맞는 회사를 찾고 있다면"
                  body="내 경험과 잘 맞는 회사와 프로젝트 아이디어를 얻을 수 있어요."
                  action="경험부터 시작하기"
                />
              </div>
            </section>
          </TerminalWindow>
        </div>
      </PageWidth>
    </main>
  );
}

/** 두 갈래 진입 카드. 무엇을 하는 길인지 셸 명령으로 한 번 더 말합니다. */
function EntryCard({
  href,
  command,
  title,
  body,
  action,
}: {
  href: string;
  command: string;
  title: string;
  body: string;
  action: string;
}) {
  return (
    <CardLink href={href} className="group flex flex-col gap-2.5 p-6 sm:p-7">
      <span className="font-mono text-meta text-accent uppercase">
        $ {command}
      </span>
      <h2 className="text-h3 font-semibold text-balance">{title}</h2>
      <p className="text-body-sm text-pretty text-ink-soft">{body}</p>
      <span className="mt-auto inline-flex min-h-9 items-center gap-2 pt-4 text-caption text-accent">
        {action}
        <ArrowRightIcon
          size={15}
          className="transition-transform duration-150 ease-out motion-safe:group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </span>
    </CardLink>
  );
}
