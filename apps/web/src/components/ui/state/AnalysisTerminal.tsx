"use client";

import { useEffect, useState } from "react";
import { TerminalWindow } from "@/components/ui/TerminalWindow";

export type TerminalStep = {
  /** 프롬프트 뒤에 한 글자씩 찍히는 명령. */
  command: string;
  /** 명령을 다 친 뒤 한 번에 나오는 응답. */
  output: string;
};

type Status = "running" | "done" | "failed";

const TYPE_MS = 42;
const HOLD_MS = 520;

/* 도는 표시. 점자 문자(⠋⠙⠹…)는 IBM Plex Mono 에 없어 다른 글꼴로 빠지므로,
   고정폭 글꼴이면 어디에나 있는 네 글자를 씁니다. */
const SPINNER_FRAMES = ["-", "\\", "|", "/"];
const SPIN_MS = 120;

const DEFAULT_LABEL: Record<Status, string> = {
  running: "분석하는 중이에요",
  done: "분석이 끝났어요",
  failed: "분석에 실패했어요",
};

/** 깜빡이는 블록 커서. 동작 줄이기 설정에서는 켜진 채로 멈춥니다. */
function Caret() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-[1.05em] w-[0.55em] translate-y-[0.15em] bg-current motion-safe:animate-[caret-blink_1.06s_steps(1,end)_infinite]"
    />
  );
}

function Spinner() {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setFrame((current) => (current + 1) % SPINNER_FRAMES.length),
      SPIN_MS,
    );
    return () => clearInterval(timer);
  }, []);

  return <span className="text-accent">{SPINNER_FRAMES[frame]}</span>;
}

/** 지난 시간. 1분이 넘으면 분을 앞에 붙입니다. */
function formatElapsed(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  return `${minutes}m ${rest}s`;
}

/**
 * 지난 시간. `since` 부터 1초마다 다시 셉니다.
 *
 * 따로 떼어 두는 것은 1초마다 이 칸만 다시 그리게 하려는 것입니다. 터미널이
 * 시간을 들고 있으면 매초 터미널 전체가 다시 그려집니다(`Spinner` 와 같은
 * 이유).
 */
function Elapsed({ since }: { since: number }) {
  const [seconds, setSeconds] = useState(() =>
    Math.floor((Date.now() - since) / 1000),
  );

  useEffect(() => {
    const timer = setInterval(
      () => setSeconds(Math.floor((Date.now() - since) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [since]);

  /* 부모가 `failed` 로 경고색이 되어도 시간은 회색으로 둡니다. */
  return <span className="text-ink-soft"> {formatElapsed(seconds)}</span>;
}

function Command({ text, caret }: { text: string; caret?: boolean }) {
  return (
    <div className="flex items-start gap-2">
      <span className="select-none text-accent">$</span>
      <span className="text-ink">{text}</span>
      {caret && <Caret />}
    </div>
  );
}

function Output({
  text,
  failed,
  spinning,
  since,
}: {
  text: string;
  failed?: boolean;
  /** 이 줄의 일이 아직 끝나지 않았다는 표시. `>` 자리에서 돕니다. */
  spinning?: boolean;
  /** 주면 줄 끝에 이때부터 지난 시간을 붙입니다. */
  since?: number;
}) {
  return (
    <div className="flex items-start gap-2 pl-4">
      <span className="select-none text-ink-muted">
        {spinning ? <Spinner /> : ">"}
      </span>
      {/* 지난 시간은 문장 안에 둡니다. 따로 두면 좁은 화면에서 줄이 꺾일 때
          오른쪽 끝으로 밀려 문장과 떨어집니다. */}
      <span className={failed ? "text-warn" : "text-ink-soft"}>
        {text}
        {since != null && <Elapsed since={since} />}
      </span>
    </div>
  );
}

/**
 * 기다리는 동안 보여주는 터미널.
 *
 * 진행률 막대를 쓰지 않습니다. 몇 퍼센트 왔는지 우리는 모르고, 모르는 숫자를
 * 화면에 적지 않기로 했습니다. 대신 지금 무엇을 하고 있는지 한 줄씩 적습니다.
 *
 * 마지막 명령까지 다 친 뒤에도 `status` 가 `running` 이면, 마지막 응답 줄의
 * `>` 자리에서 표시가 돌고 줄 끝에 지난 시간이 올라갑니다. 새 `$` 줄은 일이
 * 끝난 뒤에만 띄웁니다 — 터미널에서 새 `$` 는 "앞 명령이 끝났으니 다음 것을
 * 치라" 는 뜻이라, 기다리는 동안 띄우면 끝난 화면이나 멈춘 화면으로 읽힙니다.
 * 지난 시간은 우리가 아는 숫자라 적습니다.
 *
 * 낭독기에는 타이핑을 흘리지 않습니다. 한 글자씩 읽히기 때문에, 터미널은
 * 숨기고 상태 문장 하나만 알립니다. 그 문장은 터미널 아래에 눈으로도 보이게
 * 둡니다 — 터미널 줄은 영어라, 무엇을 기다리는지 우리말로 한 번 적어 줍니다.
 *
 * `steps` 는 렌더마다 새로 만들지 마세요. 모듈 상수로 두거나 `useMemo` 로
 * 감싸야 합니다.
 */
export function AnalysisTerminal({
  steps,
  status = "running",
  title = "refactor.me — bash",
  doneText = "Done.",
  failedText = "Failed. 다시 시도해 주세요.",
  label,
}: {
  steps: TerminalStep[];
  status?: Status;
  title?: string;
  doneText?: string;
  failedText?: string;
  label?: string;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  /* 어느 단계의 글자인지 함께 들고 있어야, 다음 단계로 넘어가는 순간 이전
     명령이 한 번 더 비칩니다. */
  const [typed, setTyped] = useState({ step: 0, text: "" });
  const [reduced, setReduced] = useState(false);
  /* 지난 시간은 이 터미널이 뜬 때부터 셉니다. 마지막 줄에 와서야 0 부터
     세면 앞의 몇 초가 빠져, 실제로 기다린 시간보다 짧게 보입니다. 시각만
     여기서 정하고, 세는 일은 `Elapsed` 가 합니다. */
  const [startedAt] = useState(() => Date.now());

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const command = steps[stepIndex]?.command;

  useEffect(() => {
    if (command == null || reduced) return;

    let timer: ReturnType<typeof setTimeout>;
    let count = 0;

    const tick = () => {
      count += 1;
      setTyped({ step: stepIndex, text: command.slice(0, count) });
      timer =
        count < command.length
          ? setTimeout(tick, TYPE_MS)
          : setTimeout(() => setStepIndex((step) => step + 1), HOLD_MS);
    };

    timer = setTimeout(tick, TYPE_MS);
    return () => clearTimeout(timer);
  }, [stepIndex, command, reduced]);

  /* 동작 줄이기 설정에서는 타이핑을 돌리지 않고 전부 찍힌 상태로 그립니다.
     마지막 줄도 돌지 않고, 지난 시간만 올라갑니다. */
  const doneCount = reduced ? steps.length : stepIndex;
  const finished = doneCount >= steps.length;
  const waiting = finished && status === "running";
  const partial = typed.step === stepIndex ? typed.text : "";

  return (
    <div className="w-full">
      <div aria-hidden="true">
        <TerminalWindow
          title={title}
          bodyClassName="flex min-h-[12.5rem] flex-col gap-1.5 leading-relaxed"
        >
          {steps.slice(0, doneCount).map((step, index) => {
            const last = waiting && index === steps.length - 1;
            return (
              <div key={step.command} className="flex flex-col gap-1.5">
                <Command text={step.command} />
                <Output
                  text={step.output}
                  spinning={last && !reduced}
                  since={last ? startedAt : undefined}
                />
              </div>
            );
          })}

          {!finished && <Command text={partial} caret />}

          {finished && status === "done" && <Output text={doneText} />}
          {finished && status === "failed" && (
            <Output text={failedText} failed />
          )}

          {finished && !waiting && (
            <div className="flex items-center gap-2 pt-2 text-ink">
              <span className="select-none text-accent">$</span>
              <Caret />
            </div>
          )}
        </TerminalWindow>
      </div>

      <p
        className="mt-3 text-caption text-ink-soft"
        role="status"
        aria-live="polite"
      >
        {label ?? DEFAULT_LABEL[status]}
      </p>
    </div>
  );
}
