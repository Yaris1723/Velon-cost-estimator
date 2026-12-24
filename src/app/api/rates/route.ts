import type { NextRequest } from "next/server";
import {
  parseLiveRates, RATE_CITIES, sourceUrlFor, STATE_NAME, STATE_SOURCE_URL, type LiveRates,
} from "@/lib/live-rates";

const ONE_HOUR = 3600;

const fetchPage = (url: string) =>
  fetch(url, {
    headers: { "User-Agent": "VelonCostEstimator/1.0", Accept: "text/html" },
    redirect: "manual",
    signal: AbortSignal.timeout(12_000),
    next: { revalidate: ONE_HOUR },
  });

export async function GET(request: NextRequest) {
  const city = request.nextUrl.searchParams.get("city") ?? "Salem";
  if (!(RATE_CITIES as readonly string[]).includes(city)) {
    return Response.json({ error: "This city is not supported." }, { status: 400 });
  }

  let sourceUrl = sourceUrlFor(city);
  let region = city;
  try {
    let response = await fetchPage(sourceUrl);
    // Only the known state page is followed; any other redirect is refused below.
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      if (new URL(location, sourceUrl).href !== STATE_SOURCE_URL) {
        throw new Error(`Unexpected redirect to ${location}`);
      }
      sourceUrl = STATE_SOURCE_URL;
      region = STATE_NAME;
      response = await fetchPage(sourceUrl);
    }
    if (!response.ok) throw new Error(`The price site answered with status ${response.status}.`);
    const result: LiveRates = {
      city,
      region,
      sourceUrl,
      fetchedAt: new Date().toISOString(),
      ...parseLiveRates(await response.text(), region),
    };
    return Response.json(result);
  } catch (error) {
    console.error("Live rates failed:", error);
    return Response.json({ error: "Live prices are not available right now." }, { status: 502 });
  }
}
