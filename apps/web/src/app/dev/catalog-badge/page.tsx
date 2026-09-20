import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/ui/AppHeader";
import { PageWidth } from "@/components/ui/PageWidth";
import { CatalogBadgePreview } from "./CatalogBadgePreview";

export const metadata: Metadata = {
  title: "카탈로그 배지 안 비교",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** "어느 직무든 해볼 수 있는 것" 카드의 표시 방식 후보를 나란히 보는 개발 전용 화면입니다(#218). */
export default function CatalogBadgePreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <>
      <AppHeader
        right={
          <span className="text-body-sm text-ink-soft">
            개발 도구 · 카탈로그 배지 안 비교
          </span>
        }
      />
      <main className="grow py-12 lg:py-14">
        <PageWidth className="flex flex-col gap-14">
          <CatalogBadgePreview />
        </PageWidth>
      </main>
    </>
  );
}
