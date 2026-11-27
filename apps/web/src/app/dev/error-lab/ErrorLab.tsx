"use client";

import { useState } from "react";
import { analyzeRepositoryForLab } from "@/lib/error-lab/boom";

function RenderBomb(): never {
  return analyzeRepositoryForLab("C-render");
}

export function ErrorLab({ enabled }: { enabled: boolean }) {
  const [renderBomb, setRenderBomb] = useState(false);
  const [serverResult, setServerResult] = useState("");

  async function callApi(labCase: string) {
    const response = await fetch(`/api/dev/error-lab?case=${labCase}`);
    setServerResult(`${labCase} → HTTP ${response.status}`);
  }

  return (
    <main className="flex flex-col items-start gap-3 p-8">
      <h1>오류 수집 확인</h1>
      <p data-testid="lab-tool">Sentry: {enabled ? "켜짐" : "꺼짐 (DSN 없음)"}</p>

      <button data-testid="case-A" onClick={() => analyzeRepositoryForLab("A-click-handler")}>
        A. 클릭 처리기에서 오류
      </button>
      <button
        data-testid="case-B"
        onClick={() => {
          void Promise.resolve().then(() =>
            analyzeRepositoryForLab("B-unhandled-rejection"),
          );
        }}
      >
        B. 처리 안 한 Promise 거절
      </button>
      <button data-testid="case-C" onClick={() => setRenderBomb(true)}>
        C. 화면 그리다 오류
      </button>
      <a data-testid="case-D" href="/dev/error-lab/server-throw">
        D. 서버 컴포넌트에서 오류
      </a>
      <button data-testid="case-E" onClick={() => void callApi("E")}>
        E. API 경로에서 오류
      </button>
      <button data-testid="case-F" onClick={() => void callApi("F")}>
        F. 잡아서 실패 응답으로 돌려준 오류
      </button>

      <p data-testid="lab-result">{serverResult}</p>
      {renderBomb ? <RenderBomb /> : null}
    </main>
  );
}
