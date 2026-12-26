import {
  CONSTRUCTION_THUMB_RULES,
  INITIAL_RATES,
  MATERIAL_CATEGORIES,
  MATERIAL_UNITS,
} from "@/lib/constants";
import type { Estimate, EstimateSummary, MaterialItem, ProjectDetails } from "@/store/useEstimateStore";

/* ------------------------------------------------------------------ */
/* Options                                                             */
/* ------------------------------------------------------------------ */

export const PROJECT_TYPES = [
  { value: "residential", label: "Residential House" },
  { value: "villa", label: "Luxury Villa" },
  { value: "commercial", label: "Commercial Building" },
  { value: "warehouse", label: "Industrial Warehouse" },
  { value: "interior", label: "Interior Fit-out" },
];

/** Rates and ranges from Velon's Smart Homeowner's Decision Guide 2026. */
export const PACKAGES = [
  { value: "essential", label: "Essential", rate: 1800, range: "₹1,800 – 2,000 / sq.ft" },
  { value: "standard", label: "Standard", rate: 2200, range: "₹2,100 – 2,600 / sq.ft" },
  { value: "premium", label: "Premium", rate: 2800, range: "₹2,800 – 3,500 / sq.ft" },
  { value: "custom", label: "Custom Build", rate: 0, range: "Enter your own rate" },
];

export const PROJECT_SCOPES = [
  { value: "new", label: "New building (empty plot)" },
  { value: "extension", label: "Existing building – add floors on top" },
];

export const NEW_FLOOR_OPTIONS = [
  { value: "1", label: "G (Ground floor only)" },
  { value: "2", label: "G+1 (Ground + 1 floor)" },
  { value: "3", label: "G+2 (Ground + 2 floors)" },
  { value: "4", label: "G+3 (Ground + 3 floors)" },
  { value: "5", label: "G+4 (Ground + 4 floors)" },
  { value: "6", label: "G+5 (Ground + 5 floors)" },
];

export const EXISTING_FLOOR_OPTIONS = [
  { value: "1", label: "Ground floor (G)" },
  { value: "2", label: "G+1" },
  { value: "3", label: "G+2" },
  { value: "4", label: "G+3" },
];

export const ADDED_FLOOR_OPTIONS = [
  { value: "1", label: "Add 1 floor" },
  { value: "2", label: "Add 2 floors" },
  { value: "3", label: "Add 3 floors" },
  { value: "4", label: "Add 4 floors" },
];

export const NEW_FOUNDATIONS = ["Isolated Footing", "Raft Foundation", "Pile Foundation"];
export const EXISTING_FOUNDATIONS = [
  "Existing, no new work",
  "Existing + strengthening",
];

/* ------------------------------------------------------------------ */
/* Labels                                                              */
/* ------------------------------------------------------------------ */

const storeyName = (storeys: number) => (storeys <= 1 ? "G" : `G+${storeys - 1}`);

/** Interior work has no floors or foundation, so it is never an extension. */
export const isExtension = (d: ProjectDetails) =>
  d.projectScope === "extension" && d.projectType !== "interior";

export function floorsLabel(d: ProjectDetails) {
  if (d.projectType === "interior") return "Not applicable";
  const floors = Math.max(1, d.floors || 1);
  if (!isExtension(d)) return storeyName(floors);
  const existing = Math.max(1, d.existingFloors || 1);
  return `Existing ${storeyName(existing)}, adding ${floors} (becomes ${storeyName(existing + floors)})`;
}

export const projectTypeLabel = (type: string) =>
  PROJECT_TYPES.find((t) => t.value === type)?.label ?? type;

export const packageLabel = (d: ProjectDetails) =>
  PACKAGES.find((p) => p.value === d.packageType)?.label ?? "";

/* ------------------------------------------------------------------ */
/* Quantities                                                          */
/* ------------------------------------------------------------------ */

/**
 * PLANNING ASSUMPTIONS - not a structural design. Ask Velon's structural
 * engineer to review these numbers, then adjust them here.
 *
 * FOUNDATION_SHARE: part of each thumb-rule quantity that sits in the
 * foundation of a ground-floor-only building with isolated footings.
 */
const FOUNDATION_SHARE: Record<string, number> = {
  cement: 0.15,
  steel: 0.15,
  sand: 0.1,
  mSand: 0.15,
  jalli40: 0.8,
  jalli20: 0.15,
  jalli12: 0,
  bricks: 0.1,
};

/** Foundation material compared with isolated footings. */
const FOUNDATION_FACTOR: Record<string, { steel: number; other: number }> = {
  "Isolated Footing": { steel: 1, other: 1 },
  "Raft Foundation": { steel: 1.8, other: 1.6 },
  "Pile Foundation": { steel: 1.6, other: 1.5 },
  "Existing, no new work": { steel: 0, other: 0 },
  "Existing + strengthening": { steel: 0.4, other: 0.4 },
};

/** Each storey above the first makes the footing 25% heavier... */
const FOUNDATION_LOAD_PER_STOREY = 0.25;
/** ...and the frame (cement and steel) 2% heavier. */
const FRAME_LOAD_PER_STOREY = 0.02;

/** One staircase flight; already inside the thumb rules, removed when not needed. */
const STAIR_FLIGHT: Record<string, number> = { cement: 12, steel: 120, mSand: 0.2, jalli20: 0.4 };

export function quantityFactor(key: string, d: ProjectDetails) {
  if (d.projectType === "interior") return 1;
  const share = FOUNDATION_SHARE[key] ?? 0;
  const floors = Math.max(1, d.floors || 1);
  const storeys = floors + (isExtension(d) ? Math.max(1, d.existingFloors || 1) : 0);
  const type = FOUNDATION_FACTOR[d.foundationType] ?? FOUNDATION_FACTOR["Isolated Footing"];
  const frame = key === "cement" || key === "steel" ? 1 + FRAME_LOAD_PER_STOREY * (storeys - 1) : 1;
  const foundation =
    (1 / floors) *
    (1 + FOUNDATION_LOAD_PER_STOREY * (storeys - 1)) *
    (key === "steel" ? type.steel : type.other);
  return (1 - share) * frame + share * foundation;
}

type Rule = keyof (typeof CONSTRUCTION_THUMB_RULES)["residential"];

/** Velon's usual brands, filled in on new estimates and editable on each one. */
const DEFAULT_BRANDS: Record<string, string> = {
  cement: "Ramco / Chettinad / UltraTech",
  steel: "Fe 500D: Vela / Amman TRY / JSW Neosteel / ARS",
  tiles: "2 x 2 ft tiles from a verified material supplier",
  paint: "Asian Paints / Berger / Nerolac",
  plumbing: "CPVC: Astral / Supreme / Ashirvad / Prince",
};

const STANDARD_MATERIALS: {
  id: string; key: string; rule: Rule; name: string; category: string; round: "int" | "decimal" | "up";
}[] = [
  { id: "1", key: "cement", rule: "cement", name: "Cement", category: MATERIAL_CATEGORIES.CEMENT, round: "int" },
  { id: "2", key: "steel", rule: "steel", name: "Steel / TMT Rods", category: MATERIAL_CATEGORIES.STEEL, round: "int" },
  { id: "3", key: "sand", rule: "sand", name: "River Sand", category: MATERIAL_CATEGORIES.SAND, round: "decimal" },
  { id: "4", key: "mSand", rule: "msand", name: "M-Sand", category: MATERIAL_CATEGORIES.MSAND, round: "decimal" },
  { id: "5", key: "jalli40", rule: "jalli40", name: "40mm Jalli", category: MATERIAL_CATEGORIES.JALLI_40, round: "decimal" },
  { id: "6", key: "jalli20", rule: "jalli20", name: "20mm Jalli", category: MATERIAL_CATEGORIES.JALLI_20, round: "decimal" },
  { id: "7", key: "jalli12", rule: "jalli12", name: "12mm Jalli", category: MATERIAL_CATEGORIES.JALLI_12, round: "decimal" },
  { id: "8", key: "bricks", rule: "bricks", name: "Bricks / Blocks", category: MATERIAL_CATEGORIES.MASONRY, round: "int" },
  { id: "9", key: "tiles", rule: "tiles", name: "Tiles", category: MATERIAL_CATEGORIES.FINISHING, round: "int" },
  { id: "10", key: "paint", rule: "paint", name: "Paint", category: MATERIAL_CATEGORIES.FINISHING, round: "int" },
  { id: "11", key: "putty", rule: "putty", name: "Putty", category: MATERIAL_CATEGORIES.FINISHING, round: "int" },
  { id: "12", key: "electrical", rule: "electrical", name: "Electrical Conduit", category: MATERIAL_CATEGORIES.ELECTRICAL, round: "int" },
  { id: "13", key: "plumbing", rule: "plumbing", name: "Plumbing Pipes", category: MATERIAL_CATEGORIES.PLUMBING, round: "int" },
  { id: "14", key: "doors", rule: "doors", name: "Doors", category: "Woodwork", round: "up" },
  { id: "15", key: "windows", rule: "windows", name: "Windows", category: "Fabrication", round: "up" },
];

/** Rate-library entries shown on the Market Rates page. */
export const LIBRARY_MATERIALS = STANDARD_MATERIALS.map(({ key, name, category }) => ({
  key, name, category, unit: MATERIAL_UNITS[key],
}));

/** Rate-library key of a standard BOQ line; undefined for lines the user added. */
export const materialKey = (item: MaterialItem) =>
  STANDARD_MATERIALS.find((m) => m.id === item.id)?.key;

/**
 * Builds the BOQ lines. When `previous` is given, lines the user added are kept
 * and standard lines keep the name, category and rate they already have.
 */
export function buildMaterials(
  d: ProjectDetails,
  rateOf: (key: string) => number,
  previous: MaterialItem[] = []
): MaterialItem[] {
  const rules = CONSTRUCTION_THUMB_RULES[d.projectType] || CONSTRUCTION_THUMB_RULES.residential;
  const flightsRemoved = d.staircase || d.projectType === "interior" ? 0 : Math.max(1, d.floors || 1);

  const standard = STANDARD_MATERIALS.map((m) => {
    const raw = Math.max(
      0,
      d.builtUpArea * rules[m.rule] * quantityFactor(m.key, d) - flightsRemoved * (STAIR_FLIGHT[m.key] ?? 0)
    );
    const quantity =
      m.round === "int" ? Math.round(raw) : m.round === "up" ? Math.ceil(raw) : Number(raw.toFixed(1));
    const old = previous.find((p) => p.id === m.id);
    const rate = old?.rate ?? rateOf(m.key) ?? INITIAL_RATES[m.key];
    return {
      id: m.id,
      name: old?.name ?? m.name,
      brand: old?.brand ?? DEFAULT_BRANDS[m.key] ?? "",
      category: old?.category ?? m.category,
      unit: MATERIAL_UNITS[m.key],
      quantity,
      rate,
      total: quantity * rate,
    };
  });

  return [...standard, ...previous.filter((p) => !materialKey(p))];
}

/* ------------------------------------------------------------------ */
/* Money                                                               */
/* ------------------------------------------------------------------ */

export interface CostInputs {
  labourRate: number;
  wastage: number;
  transportation: number;
  existingWork: number;
  miscellaneous: number;
  contractorMargin: number;
}

/** `grandTotal` is Velon's total expense. Margin is never part of it. */
export function computeSummary(d: ProjectDetails, materials: MaterialItem[], c: CostInputs): EstimateSummary {
  const materialTotal = materials.reduce((sum, m) => sum + m.quantity * m.rate, 0);
  const labourCost = d.builtUpArea * c.labourRate;
  const existingWork = isExtension(d) ? c.existingWork : 0;
  const grandTotal =
    materialTotal + (materialTotal * c.wastage) / 100 + labourCost + c.transportation + existingWork + c.miscellaneous;
  return { ...c, existingWork, materialTotal, labourCost, grandTotal };
}

type Priced = Pick<Estimate, "details" | "summary">;

/** Client price: area x sq.ft rate, or expenses + margin when no rate is entered. */
export function getProposalValue({ details, summary }: Priced) {
  const byRate = details.builtUpArea * (details.sqFtRate || 0);
  return Math.round(byRate || summary.grandTotal * (1 + (summary.contractorMargin || 0) / 100));
}

export const getExpenses = ({ summary }: Priced) => Math.round(summary.grandTotal);
export const getProfit = (e: Priced) => getProposalValue(e) - getExpenses(e);
export const isLabourMissing = ({ summary }: Priced) => !summary.labourCost;
