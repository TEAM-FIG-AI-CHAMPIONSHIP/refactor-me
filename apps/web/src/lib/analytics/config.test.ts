import { describe, expect, it } from "vitest";
import type { CaptureResult } from "posthog-js";
import { POSTHOG_OPTIONS, withPageContext } from "./config";

function event(properties: Record<string, unknown>): CaptureResult {
  return { uuid: "u", event: "evidence_clicked", properties } as CaptureResult;
}

describe("withPageContext", () => {
  it("보낸 순간의 주소에서 화면 · 회사 · 직무를 붙인다", () => {
    const out = withPageContext(
      event({ $pathname: "/companies/toss/backend", evidence_id: "ev-1" }),
    );
    expect(out?.properties).toMatchObject({
      evidence_id: "ev-1",
      screen: "company_result",
      company: "toss",
      role: "backend",
      environment: "local",
    });
  });

  it("주소가 없으면 화면을 짐작하지 않는다", () => {
    const out = withPageContext(event({ evidence_id: "ev-1" }));
    expect(out?.properties).not.toHaveProperty("screen");
    expect(out?.properties).toHaveProperty("environment");
  });

  it("버린 이벤트(null)는 그대로 버린다", () => {
    expect(withPageContext(null)).toBeNull();
  });
});

describe("POSTHOG_OPTIONS", () => {
  /* 하나라도 빠지면 PostHog 프로젝트 설정에 따라 녹화 · 자동 수집이 켜집니다
     (#349). 입력 내용이 딸려 가지 않게 막는 줄이라 시험으로 붙들어 둡니다. */
  it("정한 이벤트와 페이지 방문 말고는 아무것도 모으지 않는다", () => {
    expect(POSTHOG_OPTIONS).toMatchObject({
      capture_pageview: "history_change",
      autocapture: false,
      disable_session_recording: true,
      capture_heatmaps: false,
      capture_performance: false,
      capture_dead_clicks: false,
      disable_surveys: true,
      capture_exceptions: false,
      advanced_disable_flags: true,
      disable_external_dependency_loading: true,
    });
  });
});
