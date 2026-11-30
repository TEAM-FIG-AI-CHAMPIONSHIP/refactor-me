import { notFound } from "next/navigation";
import { connection } from "next/server";
import { errorLabEnabled } from "@/lib/error-lab/enabled";
import { errorTrackingEnabled } from "@/lib/error-tracking/config";
import { ErrorLab } from "./ErrorLab";

/**
 * 오류를 일부러 내 보는 화면 (#349). `ERROR_LAB=1` 일 때만 열립니다.
 *
 * 배포한 곳에서 오류가 빠짐없이 Sentry 까지 가는지 확인할 때 씁니다.
 */
export default async function ErrorLabPage() {
  await connection();
  if (!errorLabEnabled()) notFound();
  return <ErrorLab enabled={errorTrackingEnabled()} />;
}
