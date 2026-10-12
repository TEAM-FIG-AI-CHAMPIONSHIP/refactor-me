import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost";

/**
 * 버튼은 이 파일에서만 만듭니다. 화면마다 손으로 만들면 높이와 글자 크기가
 * 조금씩 어긋나 같은 줄에 선 버튼들이 따로 놉니다.
 *
 * 높이 44px 는 손가락 최소 히트 영역입니다. 줄이지 마세요. 크기를 화면에서
 * 덮어쓰지 않습니다 — 크기가 달라야 할 이유가 생기면 여기에 변형을 추가합니다.
 */
const VARIANTS: Record<Variant, string> = {
  /* 강조색 위의 글자는 accent-on 입니다. 테마마다 뒤집히므로 paper 나 ink 를
     직접 쓰면 한쪽 테마에서 글자가 바탕에 묻습니다. */
  primary:
    "bg-accent border-accent text-accent-on hover:bg-accent-ink hover:border-accent-ink",
  secondary:
    "bg-surface border-line-strong text-ink hover:border-accent hover:text-accent",
  ghost:
    "bg-transparent border-transparent text-ink-soft hover:text-accent hover:bg-accent-tint",
};

const BASE = [
  "inline-flex cursor-pointer items-center justify-center gap-2",
  "border text-body-sm leading-none",
  "transition-colors no-underline hover:no-underline",
  "disabled:cursor-default disabled:border-line disabled:bg-sunken disabled:text-ink-muted",
].join(" ");

/**
 * 높이 · 여백 · 굵기는 여기서 고릅니다. 화면에서 `px-0` 처럼 덮어쓰면 `cn` 이
 * 클래스를 합치기만 해서 기본값(`px-5`)이 이길 수 있습니다 — 아이콘 버튼이
 * 44px 안에 4px 만 남아 점으로 찌그러진 적이 있습니다.
 *
 *  text     기본. 44px
 *  icon     글자 없이 아이콘만 있는 44px 정사각형. 무엇을 하는지는
 *           `aria-label` 로 알립니다
 *  compact  GitHub 의 `New issue` 같은 작은 버튼. 아이콘 없이 굵은 글자
 *           하나로 섭니다. 36px 라 손가락 히트 영역(44px)보다 작으므로, 한
 *           화면의 가장 중요한 버튼이 아니라 패널 안 동작에만 씁니다.
 *           모서리는 GitHub 처럼 6px 로 조금 더 둥급니다 — 작은 버튼에 3px 를
 *           주면 각진 네모로 보여 누를 것처럼 읽히지 않습니다
 *  iconSmall  테두리 · 바탕 없이 아이콘만 떠 있는 36px 정사각형. `ghost` 와
 *           같이 쓰고, 마우스를 올리면 연한 바탕이 깔려 버튼인 것이
 *           드러납니다. `compact` 처럼 44px 보다 작으니 보조 동작에만 씁니다
 */
const SHAPES = {
  text: "min-h-11 rounded-btn px-5 py-3 font-medium",
  icon: "size-11 shrink-0 rounded-btn p-0 font-medium",
  compact: "min-h-9 rounded-md px-4 py-2 font-semibold",
  iconSmall: "size-9 shrink-0 rounded-md p-0 font-medium",
} as const;

export function Button({
  variant = "secondary",
  shape = "text",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  shape?: keyof typeof SHAPES;
}) {
  return (
    <button
      className={cn(BASE, SHAPES[shape], VARIANTS[variant], className)}
      {...props}
    />
  );
}

/** 눌러서 다른 화면으로 가는 것. 생김새는 Button 과 같습니다. */
export function ButtonLink({
  variant = "secondary",
  shape = "text",
  className,
  href,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: Variant;
  shape?: keyof typeof SHAPES;
  href: string;
}) {
  return (
    <Link
      href={href}
      className={cn(BASE, SHAPES[shape], VARIANTS[variant], className)}
      {...props}
    />
  );
}
