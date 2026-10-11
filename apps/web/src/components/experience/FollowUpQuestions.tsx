"use client";

import type { ExperienceItem } from "@/types/data";
import { Button } from "@/components/ui/Button";
import { cardStyle } from "@/components/ui/Card";
import type { FollowUpAnswer } from "@/lib/follow-up";

/**
 * 경험이 모자랄 때 한 번 더 묻는 칸(#256).
 *
 * 경험 입력의 "다음" 뒤와 `/me` 맨 위, 두 곳에서 씁니다. 무엇을 물을지는
 * `pickFollowUpQuestions()`, 답을 어떻게 반영할지는 `applyAnswer()` 가
 * 정합니다. 여기는 그리기만 합니다.
 *
 * 문구는 카탈로그의 `label` · `description` 을 그대로 씁니다 — 질문용
 * 문장을 따로 두면 같은 항목이 두 이름을 갖게 됩니다.
 *
 * "아니요" 는 저장하지 않습니다. 고르지 않은 것과 같은 뜻이라 저장 형식을
 * 바꿀 이유가 없고, 화면에 답한 표시만 남깁니다.
 */
export function FollowUpQuestions({
  items,
  answers,
  onAnswer,
}: {
  items: ExperienceItem[];
  answers: Record<string, FollowUpAnswer>;
  onAnswer: (id: string, answer: FollowUpAnswer) => void;
}) {
  return (
    <section className="flex flex-col gap-3.5" aria-labelledby="follow-up-title">
      <div className="flex flex-wrap items-baseline gap-2.5 border-b border-line-strong pb-2.5">
        <h2
          id="follow-up-title"
          className="text-h3 font-semibold sm:text-[1.125rem]"
        >
          몇 가지만 더 물어볼게요
        </h2>
        <p className="font-mono text-caption text-ink-muted">
          해 봤다고 답하면 결과에 바로 반영돼요
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {items.map((item) => {
          const answer = answers[item.id];
          return (
            <li
              key={item.id}
              className={cardStyle("static", {
                selected: answer === "yes",
                className:
                  "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
              })}
            >
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-body font-medium">{item.label}, 해 봤나요?</p>
                {item.description && (
                  <p className="text-body-sm text-ink-soft">{item.description}</p>
                )}
              </div>
              <div
                role="group"
                aria-label={`${item.label} 답하기`}
                className="flex shrink-0 gap-2"
              >
                <Button
                  variant={answer === "yes" ? "primary" : "secondary"}
                  aria-pressed={answer === "yes"}
                  onClick={() => onAnswer(item.id, "yes")}
                >
                  해 봤어요
                </Button>
                <Button
                  variant={answer === "no" ? "primary" : "secondary"}
                  aria-pressed={answer === "no"}
                  onClick={() => onAnswer(item.id, "no")}
                >
                  아니요
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
