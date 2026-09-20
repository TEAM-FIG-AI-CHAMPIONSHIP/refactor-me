import { MainLogo } from "@/components/ui/Logo";
import { TerminalWindow } from "@/components/ui/TerminalWindow";

/**
 * 투표·제출용 썸네일 (1200×630).
 *
 * 화면이 아니라 캡처 대상입니다. 크기를 px 로 고정해 스크린샷이 늘 같은
 * 구도가 되게 합니다. 사용처가 생기면 이 라우트를 지워도 됩니다.
 *
 * 로고 아래에 "글 → 문제 → 프로젝트" 세 칸을 놓아, 이름을 몰라도 무엇을
 * 해주는 서비스인지 그림으로 읽히게 합니다. 내용은 게시된 실제 결과
 * (어피닛 · 서버·백엔드)에서 줄였습니다.
 */
export default async function ThumbnailPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; theme?: string }>;
}) {
  const { v, theme } = await searchParams;
  return (
    <main className="flex h-[630px] w-[1200px] items-center justify-center bg-paper p-8">
      {/* 캡처에 개발 서버 배지가 찍히지 않게 합니다. */}
      <style>{"nextjs-portal{display:none}"}</style>
      {/* ?theme=dark 로 다크 캡처를 뜹니다. 저장된 테마와 무관하게 이 캡처만 바꿉니다. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `document.documentElement.setAttribute("data-theme",${JSON.stringify(theme === "dark" ? "dark" : "light")})`,
        }}
      />
      {v === "hero" ? <Hero /> : v === "companies" ? <Companies /> : <Flow />}
    </main>
  );
}

/**
 * 왼쪽은 이름과 한 문장, 오른쪽은 실제 결과 카드입니다. 문장만으로는 무엇을
 * 주는지 안 읽혀서, 받게 되는 것 자체를 크게 보여 줍니다.
 */
function Hero() {
  return (
    <TerminalWindow
      title="refactor.me — bash"
      className="flex h-full w-full flex-col"
      bodyClassName="flex grow items-center gap-10 px-12 font-sans"
    >
      <div className="flex w-[460px] shrink-0 flex-col gap-6">
        <MainLogo className="h-28 sm:h-28 lg:h-28" />
        <p className="text-h1 leading-tight font-semibold break-keep">
          기업 기술 블로그를 읽고
          <br />
          <span className="text-accent">지금 만들 프로젝트</span>를
          <br />
          근거와 함께 제안해요
        </p>
        <p className="font-mono text-caption text-comment">
          # 기업이 반복해 푸는 문제에서 시작합니다
        </p>
      </div>

      <div className="flex grow flex-col gap-4 rounded-lg border border-accent-line bg-accent-tint p-6">
        <div className="flex items-center gap-2">
          <Chip>어피닛</Chip>
          <Chip>서버·백엔드</Chip>
          <span className="ml-auto font-mono text-meta text-comment">
            # 제안 결과
          </span>
        </div>
        <p className="text-h3 leading-snug font-semibold break-keep">
          파트너 5곳의 심사 규칙을 동시에 돌려 대출 오퍼 여러 장 뽑기
        </p>
        <ol className="flex flex-col gap-2">
          {[
            "신청 1건에 오퍼 N건 데이터 모델 설계",
            "규칙 엔진 5개 병렬 실행 API",
            "파트너별 타임아웃과 실패 격리",
          ].map((t, i) => (
            <li
              key={t}
              className="flex items-center gap-3 rounded-md border border-line-strong bg-surface px-4 py-2.5 text-body-sm"
            >
              <span className="font-mono text-accent">{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
        <p className="font-mono text-meta text-comment">
          # 근거: 기술 블로그 원문 링크
        </p>
      </div>
    </TerminalWindow>
  );
}

/**
 * 회사 이름이 먼저 보이는 버전. "누구의 글을 읽는가" 를 실제 게시된 33곳의
 * 이름으로 보여 주고, 그 끝에 결과 한 줄을 붙입니다. 상표 로고는 쓰지 않고
 * 이름 글자만 씁니다.
 */
const COMPANY_NAMES = [
  "네이버",
  "카카오",
  "토스",
  "배달의민족",
  "당근",
  "라인플러스",
  "컬리",
  "올리브영",
  "쏘카",
  "여기어때",
  "마이리얼트립",
  "인프런",
  "채널톡",
  "컴투스",
  "업스테이지",
  "LG AI연구원",
  "삼성",
  "NHN Cloud",
  "kt cloud",
  "어피닛",
  "버즈빌",
];

function Companies() {
  return (
    <TerminalWindow
      title="refactor.me — bash"
      className="flex h-full w-full flex-col"
      bodyClassName="flex grow flex-col justify-center gap-6 px-12 font-sans"
    >
      <div className="flex items-center justify-between">
        <MainLogo className="h-20 sm:h-20 lg:h-20" />
        <span className="font-mono text-caption text-comment">
          # 기업이 반복해 푸는 문제에서 시작합니다
        </span>
      </div>

      <p className="text-h1 leading-tight font-semibold break-keep">
        <span className="text-accent">33개 기업</span>의 기술 블로그를 읽고,
        <br />내 다음 프로젝트를 제안해요
      </p>

      <div className="flex flex-wrap gap-2">
        {COMPANY_NAMES.map((n) => (
          <Chip key={n}>{n}</Chip>
        ))}
        <span className="px-2 py-1 font-mono text-body-sm text-ink-muted">
          + {33 - COMPANY_NAMES.length}곳
        </span>
      </div>

      <div className="flex items-center gap-4 rounded-lg border border-accent-line bg-accent-tint px-6 py-4">
        <span className="font-mono text-meta whitespace-nowrap text-accent">
          예) 어피닛 · 백엔드 →
        </span>
        <span className="text-body font-semibold break-keep">
          파트너 5곳의 심사 규칙을 동시에 돌려 대출 오퍼 여러 장 뽑기
        </span>
      </div>
    </TerminalWindow>
  );
}

function Flow() {
  return (
    <>
      <TerminalWindow
        title="refactor.me — bash"
        className="flex h-full w-full flex-col"
        bodyClassName="flex grow flex-col justify-center gap-7 px-10 font-sans"
      >
        <div className="flex items-center justify-between gap-6">
          <MainLogo className="h-28 sm:h-28 lg:h-28" />
          <div className="flex flex-col gap-2 text-right">
            <p className="text-h2 leading-tight font-semibold">
              기업 기술 블로그를 읽고
              <br />
              <span className="text-accent">내 다음 프로젝트</span>를 제안해요
            </p>
            <p className="font-mono text-caption text-comment">
              # 기업이 반복해 푸는 문제에서 시작합니다
            </p>
          </div>
        </div>

        <div className="flex items-stretch gap-3">
          <Column step="1" label="기업의 글을 모으고" className="w-[230px]">
            <p className="mb-1 text-body font-semibold">어피닛 · 서버·백엔드</p>
            <Chip>기술 블로그 4편</Chip>
            <Chip>채용 공고</Chip>
          </Column>
          <Arrow />
          <Column step="2" label="반복되는 문제를 찾고" className="w-[330px]">
            <Row>사내 AI 에이전트 업무 위임 구조와 데이터 거버넌스</Row>
            <Row>파트너 룰 엔진을 병렬 실행하는 대출 오퍼 생성 서버</Row>
          </Column>
          <Arrow />
          <Column
            step="3"
            label="만들 프로젝트를 제안해요"
            className="grow"
            highlight
          >
            <p className="text-body-lg font-semibold break-keep">
              파트너 5곳의 심사 규칙을 동시에 돌려 대출 오퍼 여러 장 뽑기
            </p>
            <ul className="flex flex-col gap-1.5 text-body-sm text-ink-soft">
              <li>✓ 신청 1건에 오퍼 N건 데이터 모델 설계</li>
              <li>✓ 규칙 엔진 5개 병렬 실행 API</li>
              <li>✓ 파트너별 타임아웃과 실패 격리</li>
            </ul>
            <span className="mt-auto font-mono text-meta text-comment">
              # 근거: 블로그 원문 링크 포함
            </span>
          </Column>
        </div>
      </TerminalWindow>
    </>
  );
}

function Column({
  step,
  label,
  className,
  highlight,
  children,
}: {
  step: string;
  label: string;
  className?: string;
  highlight?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-2.5 rounded-lg border p-5 ${
        highlight
          ? "border-accent-line bg-accent-tint"
          : "border-line-strong bg-sunken"
      } ${className ?? ""}`}
    >
      <span className="font-mono text-meta text-accent">
        {step}. {label}
      </span>
      {children}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="w-fit rounded-full border border-line-strong bg-surface px-3 py-1 text-body-sm text-ink-soft">
      {children}
    </span>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-md border border-line-strong bg-surface px-3 py-2.5 text-body-sm break-keep">
      {children}
    </p>
  );
}

function Arrow() {
  return (
    <span aria-hidden="true" className="flex items-center text-h3 text-accent">
      →
    </span>
  );
}
