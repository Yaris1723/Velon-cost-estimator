import type { NextRequest } from "next/server";
import { parseLiveRates, RATE_CITIES, sourceUrlFor, type LiveRates } from "@/lib/live-rates";

const ONE_HOUR = 3600;

export async function GET(request: NextRequest) {
  const city = request.nextUrl.searchParams.get("city") ?? "Salem";
  if (!(RATE_CITIES as readonly string[]).includes(city)) {
    return Response.json({ error: "This city is not supported." }, { status: 400 });
  }

  const sourceUrl = sourceUrlFor(city);
  try {
    const response = await fetch(sourceUrl, {
      headers: { "User-Agent": "VelonCostEstimator/1.0", Accept: "text/html" },
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
      next: { revalidate: ONE_HOUR },
    });
    if (!response.ok) throw new Error(`The price site answered with status ${response.status}.`);
    const result: LiveRates = {
      city,
      sourceUrl,
      fetchedAt: new Date().toISOString(),
      ...parseLiveRates(await response.text(), city),
    };
    return Response.json(result);
  } catch (error) {
    console.error("Live rates failed:", error);
    return Response.json({ error: "Live prices are not available right now." }, { status: 502 });
  }
}
