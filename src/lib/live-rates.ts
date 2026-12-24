/**
 * Live material rates, read from the public Tamil Nadu price lists on
 * property.todaypricerates.com. Every value must pass a unit check and a sane
 * price range, so a changed or hijacked page cannot put a wrong price in a BOQ.
 */

export const RATE_CITIES = [
  "Salem", "Dharmapuri", "Namakkal", "Erode", "Karur", "Coimbatore",
  "Tirupur", "Tiruchirappalli", "Madurai", "Vellore", "Chennai",
] as const;

export interface LiveRate {
  rate: number;
  min: number;
  max: number;
  /** Converted from a per-ton range in the page text, so less exact. */
  approx?: boolean;
}

export interface LiveRates {
  city: string;
  /** Area the prices are for: the city, or the state when the source has no list for that city. */
  region?: string;
  sourceUrl: string;
  /** Month the source says its list was updated, e.g. "December 2026". */
  sourceUpdated: string;
  fetchedAt: string;
  rates: Record<string, LiveRate>;
}

export const sourceUrlFor = (city: string) =>
  `https://property.todaypricerates.com/construction-building-materials-rate-in-${city}`;

export const STATE_NAME = "Tamil Nadu";
/** The source redirects cities without their own list to this page. */
export const STATE_SOURCE_URL =
  "https://property.todaypricerates.com/Tamil-Nadu-construction-building-materials-rate";

const TABLE_ROWS: { key: string; name: string; unit: string; divide?: number; low: number; high: number }[] = [
  { key: "cement", name: "cement", unit: "bag", low: 200, high: 800 },
  { key: "steel", name: "tmt steel", unit: "ton", divide: 1000, low: 35, high: 130 },
  { key: "sand", name: "river sand", unit: "unit (100 cft)", low: 3000, high: 25000 },
  { key: "mSand", name: "m sand", unit: "unit (100 cft)", low: 2000, high: 20000 },
  { key: "bricks", name: "clay bricks", unit: "piece", low: 4, high: 30 },
  { key: "tiles", name: "tiles", unit: "sq.ft", low: 20, high: 400 },
  { key: "paint", name: "paint per litre", unit: "litre", low: 100, high: 1200 },
];

/** 1 Unit = 100 cft = 2.83 cu.m, about 4.5 tons of broken stone. */
const TONS_PER_UNIT = 4.5;
const TEXT_ROWS = [
  { key: "jalli40", label: "40mm Aggregate", low: 2000, high: 15000 },
  { key: "jalli20", label: "20mm Aggregate", low: 2000, high: 15000 },
];

const clean = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&#8377;|&#x20b9;|₹/gi, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const toNumber = (text: string) => Number(text.replace(/,/g, "").trim());

export function parseLiveRates(html: string, region: string): Pick<LiveRates, "rates" | "sourceUpdated"> {
  const heading = clean(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ?? "").toLowerCase();
  if (!heading.includes("construction materials price list") || !heading.includes(region.toLowerCase())) {
    throw new Error("The price page has changed or is not available.");
  }

  const rates: Record<string, LiveRate> = {};
  const accept = (key: string, min: number, rate: number, max: number, low: number, high: number, approx?: boolean) => {
    const valid = [min, rate, max].every(Number.isFinite) && min <= rate && rate <= max && min >= low && max <= high;
    if (valid && !rates[key]) rates[key] = approx ? { rate, min, max, approx } : { rate, min, max };
  };

  for (const [, row] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => clean(c[1]));
    if (cells.length !== 5) continue;
    const spec = TABLE_ROWS.find((r) => r.name === cells[0].toLowerCase() && r.unit === cells[1].toLowerCase());
    if (!spec) continue;
    const [min, rate, max] = cells.slice(2).map((c) => toNumber(c) / (spec.divide ?? 1));
    accept(spec.key, min, rate, max, spec.low, spec.high);
  }

  const text = clean(html.replace(/<script[\s\S]*?<\/script>/gi, ""));
  for (const spec of TEXT_ROWS) {
    const match = text.match(new RegExp(`${spec.label}:\\s*([\\d,]+)\\s*[–-]\\s*([\\d,]+)\\s*per ton`, "i"));
    if (!match) continue;
    const [min, max] = [match[1], match[2]].map((v) => Math.round((toNumber(v) * TONS_PER_UNIT) / 10) * 10);
    accept(spec.key, min, Math.round((min + max) / 20) * 10, max, spec.low, spec.high, true);
  }

  if (!rates.cement || !rates.steel || Object.keys(rates).length < 4) {
    throw new Error("The price page did not have enough valid prices.");
  }
  return { rates, sourceUpdated: text.match(/Last Updated:\s*([A-Za-z]+ \d{4})/i)?.[1] ?? "date not given" };
}
