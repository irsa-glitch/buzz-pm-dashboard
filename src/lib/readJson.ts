export async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  try {
    const body = JSON.parse(text) as unknown;
    if (body && typeof body === "object") return body as Record<string, unknown>;
  } catch {
    // Fall through to the readable error below.
  }
  throw new Error("Could not load the board");
}
