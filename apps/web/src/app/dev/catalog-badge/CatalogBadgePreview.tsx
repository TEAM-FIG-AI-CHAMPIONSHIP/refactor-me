"use client";

import { useState, type ReactNode } from "react";
import { cardStyle } from "@/components/ui/Card";
import { CheckMark } from "@/components/ui/CheckMark";
import { Chip } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";

type Level = "strong" | "needs" | "none";

type Sample = { label: string; description: string; level: Level };

/* 위 확인 칸에서 강한 근거로 올라온 것 · 확인 필요로 올라온 것 · 안 올라온 것. */
const SAMPLES: Sample[] = [
  {
    label: "공통 오류 처리",
    description:
      "예외를 일관된 형식으로 처리하고 호출자가 실패 원인을 구분할 수 있게 만들어 봤다",
    level: "strong",
  },
  {
    label: "실행 환경 재현",
    description:
      "컨테이너 등으로 개발·실행 환경을 다른 사람도 같은 조건에서 재현할 수 있게 만들어 봤다",
    level: "needs",
  },
  {
    label: "코드 품질 자동화",
    description:
      "린트·포맷·정적 분석 같은 품질 검사를 자동으로 실행되게 구성해 봤다",
    level: "none",
  },
];

/** 카드 한 장. 실제 `CheckboxCard` 와 같은 뼈대이고 표시 방식만 바꿔 끼웁니다. */
function Card({
  sample,
  chip,
  footer,
  leftBar,
  dim,
}: {
  sample: Sample;
  chip?: string;
  footer?: ReactNode;
  leftBar?: boolean;
  dim?: boolean;
}) {
  const [checked, setChecked] = useState(false);

  return (
    <label
      className={cardStyle("action", {
        selected: checked,
        className: cn(
          "group relative flex h-full min-h-11 cursor-pointer flex-col gap-1.5 p-4 pr-10",
          leftBar && "border-l-4 border-l-accent",
          dim && "opacity-50",
        ),
      })}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => setChecked(e.target.checked)}
        className="sr-only"
      />
      <CheckMark checked={checked} />
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="text-h3 font-semibold text-pretty">
          {sample.label}
        </span>
        {chip && (
          <Chip className="border border-line-strong font-semibold">
            {chip}
          </Chip>
        )}
      </span>
      <span className="text-body-sm break-keep text-pretty text-ink-soft">
        {sample.description}
      </span>
      {footer}
    </label>
  );
}

function Option({
  code,
  title,
  note,
  children,
}: {
  code: string;
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2">
        <h2 className="text-h3 font-semibold">
          <span className="font-mono text-ink-muted">{code}</span> {title}
        </h2>
        {note && <p className="text-caption text-ink-soft">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Grid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">{children}</div>
  );
}

/** 문구만 바꾸는 안. 강한 근거·확인 필요·없음 세 장을 같은 문구로 보여 줍니다. */
function TextOption({ code, text }: { code: string; text: string }) {
  return (
    <Option code={code} title={`문구 “${text}”`}>
      <Grid>
        {SAMPLES.map((s) => (
          <Card
            key={s.label}
            sample={s}
            chip={s.level === "none" ? undefined : text}
          />
        ))}
      </Grid>
    </Option>
  );
}

export function CatalogBadgePreview() {
  return (
    <>
      <p className="max-w-3xl text-body text-ink-soft">
        카드 세 장 중 첫째는 위 확인 칸에서 <b>강한 근거</b>로, 둘째는{" "}
        <b>확인 필요</b>로 올라온 항목, 셋째는 위에 안 올라온 항목입니다. 카드는
        눌러서 체크해 볼 수 있습니다.
      </p>

      <Option
        code="현재"
        title="등급을 그대로 적은 칩"
        note="강한 근거 / 확인 필요"
      >
        <Grid>
          <Card sample={SAMPLES[0]} chip="강한 근거" />
          <Card sample={SAMPLES[1]} chip="확인 필요" />
          <Card sample={SAMPLES[2]} />
        </Grid>
      </Option>

      <TextOption code="문구 1" text="위에서 찾음" />
      <TextOption code="문구 2" text="코드에서 발견" />
      <TextOption code="문구 3" text="저장소 근거 있음" />
      <TextOption code="문구 4" text="위 후보와 같은 항목" />

      <Option
        code="A"
        title="글자 없이 왼쪽 강조선"
        note="배지가 없어서 제목 줄이 어긋나지 않습니다"
      >
        <Grid>
          <Card sample={SAMPLES[0]} leftBar />
          <Card sample={SAMPLES[1]} leftBar />
          <Card sample={SAMPLES[2]} />
        </Grid>
      </Option>

      <Option
        code="B"
        title="“↑ 위에서 보기” 링크"
        note="누르면 위 후보 카드로 이동(여기서는 페이지 맨 위)"
      >
        <Grid>
          {SAMPLES.map((s) => (
            <Card
              key={s.label}
              sample={s}
              footer={
                s.level === "none" ? undefined : (
                  <a
                    href="#top"
                    className="mt-auto pt-1 text-caption font-semibold text-accent underline underline-offset-2"
                  >
                    ↑ 위에서 보기
                  </a>
                )
              }
            />
          ))}
        </Grid>
      </Option>

      <Option
        code="C"
        title="소제목 옆 한 줄 요약"
        note="카드에는 아무 표시도 없습니다"
      >
        <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2.5">
          <h3 className="text-h3 font-semibold sm:text-[1.125rem]">
            어느 직무든 해볼 수 있는 것
          </h3>
          <p className="font-mono text-caption text-ink-muted">
            이 중 2개는 저장소에서 찾았어요
          </p>
        </div>
        <Grid>
          {SAMPLES.map((s) => (
            <Card key={s.label} sample={s} />
          ))}
        </Grid>
      </Option>

      <Option
        code="D"
        title="중복 흐리게 — 위에서 고르게"
        note="위에 올라온 항목은 카탈로그에서 흐려지고, 위 카드에서만 고릅니다"
      >
        <Grid>
          <Card
            sample={SAMPLES[0]}
            dim
            footer={
              <span className="mt-auto pt-1 text-caption text-ink-soft">
                ↑ 위 카드에서 골라 주세요
              </span>
            }
          />
          <Card
            sample={SAMPLES[1]}
            dim
            footer={
              <span className="mt-auto pt-1 text-caption text-ink-soft">
                ↑ 위 카드에서 골라 주세요
              </span>
            }
          />
          <Card sample={SAMPLES[2]} />
        </Grid>
      </Option>
    </>
  );
}
