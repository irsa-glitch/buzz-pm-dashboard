import { cookies } from "next/headers";
import { Lock } from "@/components/Lock";
import { Report } from "@/components/Report";
import { COOKIE_NAME, cookieUnlocks, passwordConfigured } from "@/lib/gate";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const jar = await cookies();
  if (!cookieUnlocks(jar.get(COOKIE_NAME)?.value)) {
    return <Lock configured={passwordConfigured()} />;
  }
  const { id } = await params;
  return <Report projectId={id} />;
}
