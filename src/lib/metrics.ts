export type PsiScores = {
  performance: number | null;
  seo: number | null;
  accessibility: number | null;
};

export type Cwv = {
  lcp: number | null;
  inp: number | null;
  cls: number | null;
};

export type MetricSnapshot = {
  stage: "before" | "launch" | "plus30" | "plus90";
  url: string;
  capturedAt: string;
  mobile: PsiScores;
  desktop: PsiScores;
  cwv: Cwv;
};

const CACHE_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; mobile: PsiScores; desktop: PsiScores; cwv: Cwv }>();

export async function measureUrl(url: string): Promise<{ mobile: PsiScores; desktop: PsiScores; cwv: Cwv }> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit;
  const [mobile, desktop] = await Promise.all([runPsi(url, "mobile"), runPsi(url, "desktop")]);
  const value = { at: Date.now(), mobile: mobile.scores, desktop: desktop.scores, cwv: mobile.cwv };
  cache.set(url, value);
  return value;
}

async function runPsi(url: string, strategy: "mobile" | "desktop"): Promise<{ scores: PsiScores; cwv: Cwv }> {
  const empty = { scores: { performance: null, seo: null, accessibility: null }, cwv: { lcp: null, inp: null, cls: null } };
  try {
    const endpoint = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
    endpoint.searchParams.set("url", url);
    endpoint.searchParams.set("strategy", strategy);
    endpoint.searchParams.append("category", "performance");
    endpoint.searchParams.append("category", "seo");
    endpoint.searchParams.append("category", "accessibility");
    const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!response.ok) return empty;
    const body = (await response.json()) as {
      lighthouseResult?: { categories?: Record<string, { score?: number }> };
      loadingExperience?: { metrics?: Record<string, { percentile?: number }> };
    };
    const categories = body.lighthouseResult?.categories ?? {};
    const metrics = body.loadingExperience?.metrics ?? {};
    return {
      scores: {
        performance: pct(categories.performance?.score),
        seo: pct(categories.seo?.score),
        accessibility: pct(categories.accessibility?.score),
      },
      cwv: {
        lcp: metrics.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? null,
        inp: metrics.INTERACTION_TO_NEXT_PAINT?.percentile ?? null,
        cls: metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile != null ? metrics.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100 : null,
      },
    };
  } catch {
    return empty;
  }
}

function pct(score: number | undefined): number | null {
  if (score == null || !Number.isFinite(score)) return null;
  return Math.round(score * 100);
}
