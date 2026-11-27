import { notFound } from "next/navigation";
import { connection } from "next/server";
import { analyzeRepositoryForLab } from "@/lib/error-lab/boom";
import { errorLabEnabled } from "@/lib/error-lab/enabled";

/** D. 서버 컴포넌트를 그리다가 나는 오류. */
export default async function ServerThrowPage() {
  await connection();
  if (!errorLabEnabled()) notFound();
  return analyzeRepositoryForLab("D-server-component");
}
