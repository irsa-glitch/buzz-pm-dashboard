import { cookies } from "next/headers";
import { Home } from "@/components/Home";
import { Lock } from "@/components/Lock";
import { COOKIE_NAME, cookieUnlocks, passwordConfigured } from "@/lib/gate";

export const dynamic = "force-dynamic";

export default async function Page() {
  const jar = await cookies();
  if (!cookieUnlocks(jar.get(COOKIE_NAME)?.value)) {
    return <Lock configured={passwordConfigured()} />;
  }
  return <Home />;
}
