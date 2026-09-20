import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getExperienceCatalog } from "@/lib/data";
import { CandidateSeed } from "./CandidateSeed";

export const metadata: Metadata = {
  title: "경험 후보 확인 칸 미리보기",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * 저장소 분석(`ANTHROPIC_API_KEY`) 없이 경험 입력 화면의 근거 배지를 보는 개발
 * 전용 진입점입니다(#218). 예시 후보를 세션에 심고 실제 화면으로 보냅니다.
 */
export default function CandidateConfirmPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return <CandidateSeed catalogVersion={getExperienceCatalog().version} />;
}
