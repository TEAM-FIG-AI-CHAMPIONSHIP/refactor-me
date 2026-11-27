"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/error-tracking/report";

export default function ErrorLabError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <main className="p-8">
      <p data-testid="lab-error">오류 화면: {error.message}</p>
      <p>digest: {error.digest ?? "없음"}</p>
    </main>
  );
}
