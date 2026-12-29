import { requireIdentity, type VerifiedIdentity } from "../../cursor/identity";

export type Viewer = {
  sub: string;
  name: string;
  simulated: boolean;
  kind: "person" | "key";
};

export async function requireViewer(request: Request): Promise<Viewer | Response> {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;
  return toViewer(identity);
}

export function toViewer(identity: VerifiedIdentity): Viewer {
  const name =
    identity.kind === "key"
      ? identity.name || "API key"
      : identity.name || identity.email || "Signed-in user";
  return {
    sub: identity.sub,
    name,
    simulated: identity.simulated,
    kind: identity.kind,
  };
}

