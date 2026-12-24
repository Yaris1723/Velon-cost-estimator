import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import type { Estimate } from "@/store/useEstimateStore";
import {
  floorsLabel, getExpenses, getProfit, getProposalValue, isExtension, isLabourMissing, packageLabel, projectTypeLabel,
} from "@/lib/estimate";
import { formatNumber } from "@/lib/utils";
import markImage from "@/assets/velon-mark.png";

type Exportable = Pick<Estimate, "details" | "materials" | "summary">;

const NAVY: [number, number, number] = [3, 36, 87];
const GOLD: [number, number, number] = [201, 146, 30];
const MARGIN = 15;
const RIGHT = 210 - MARGIN;

const INCLUDED =
  "Structural design, construction works, flooring tiles (within specification), electrical, plumbing, CP fittings, painting, waterproofing, damp proofing, UPVC windows, main door and hardware.";
const NOT_INCLUDED =
  "Legal compliance and approval charges, EB deposit, electrical board charges, borewell, sump, septic tank, choke pit, compound wall, compound gate and main gate, interior works.";

// The built-in PDF fonts have no rupee sign.
const rs = (value: number) => `${value < 0 ? "-" : ""}Rs. ${formatNumber(Math.abs(Math.round(value)))}`;

export const fileBase = (e: Exportable) =>
  (e.details.projectName || "Estimate").replace(/[^\p{L}\p{M}\p{N} _-]/gu, "").trim().replace(/\s+/g, "_") || "Estimate";

const lastY = (doc: jsPDF) =>
  (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

let logoPromise: Promise<string | null> | undefined;

/** Logo as a data URL. Null when it cannot load; the PDF then has no logo. */
export function loadPdfLogo() {
  logoPromise ??= fetch(markImage.src)
    .then((response) => {
      if (!response.ok) throw new Error("Logo not available");
      return response.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        })
    )
    .catch(() => {
      logoPromise = undefined;
      return null;
    });
  return logoPromise;
}

function startDocument(e: Exportable, title: string, logo: string | null) {
  const { details: d } = e;
  const doc = new jsPDF();
  if (logo) doc.addImage(logo, "PNG", MARGIN, 9, 19, 19, undefined, "FAST");
  const textX = logo ? MARGIN + 23 : MARGIN;
  doc.setTextColor(...NAVY).setFont("helvetica", "bold").setFontSize(18);
  doc.text("VELON", textX, 17, { charSpace: 1.2 });
  doc.setTextColor(...GOLD).setFontSize(9).text("CONSTRUCTIONS", textX, 22, { charSpace: 0.6 });
  doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(90);
  doc.text("Dream  •  Build  •  Deliver", textX, 27);
  doc.setFontSize(9);
  doc.text("8489964715", RIGHT, 18, { align: "right" });
  doc.text("velonconstructions@gmail.com", RIGHT, 23, { align: "right" });
  doc.setDrawColor(...GOLD).setLineWidth(0.6).line(MARGIN, 31, RIGHT, 31);
  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...NAVY);
  doc.text(title, MARGIN, 40);

  const rows = [
    ["Project", d.projectName || "-", "Date", d.date],
    ["Client", d.clientName || "-", "Type", projectTypeLabel(d.projectType)],
    ["Location", d.location || "-", isExtension(d) ? "New area" : "Built-up area", `${formatNumber(d.builtUpArea)} sq.ft`],
    ["Floors", floorsLabel(d), "Package", packageLabel(d) || "-"],
  ];
  if (d.projectType !== "interior") rows.push(["Foundation", d.foundationType, "", ""]);
  autoTable(doc, {
    startY: 44,
    body: rows,
    theme: "plain",
    margin: { left: MARGIN, right: MARGIN },
    styles: { fontSize: 9, cellPadding: { top: 1.2, bottom: 1.2, left: 0, right: 3 }, textColor: 40 },
    columnStyles: {
      0: { cellWidth: 24, textColor: 120 },
      1: { cellWidth: 78, fontStyle: "bold" },
      2: { cellWidth: 26, textColor: 120 },
      3: { fontStyle: "bold" },
    },
  });
  return doc;
}

function addTotals(doc: jsPDF, rows: [string, string][], boldRows: number[], startY: number) {
  autoTable(doc, {
    startY,
    body: rows,
    theme: "plain",
    margin: { left: 90, right: MARGIN },
    pageBreak: "avoid",
    styles: { fontSize: 9.5, cellPadding: 1.6, textColor: 60 },
    columnStyles: { 1: { halign: "right", cellWidth: 40 } },
    didParseCell: ({ row, cell }) => {
      if (boldRows.includes(row.index)) {
        cell.styles.fontStyle = "bold";
        cell.styles.textColor = NAVY;
        cell.styles.fillColor = [244, 240, 230];
      }
    },
  });
}

/** Safe to send to a client: no rates, costs or profit. */
export function buildClientQuote(e: Exportable, logo: string | null) {
  const { details: d, materials } = e;
  const doc = startDocument(e, "Construction Estimate", logo);

  const price: [string, string][] = d.sqFtRate
    ? [
        ["Area", `${formatNumber(d.builtUpArea)} sq.ft`],
        ["Rate per sq.ft", rs(d.sqFtRate)],
        ["Total estimate", rs(getProposalValue(e))],
      ]
    : [["Total estimate", rs(getProposalValue(e))]];
  addTotals(doc, price, [price.length - 1], lastY(doc) + 5);

  autoTable(doc, {
    startY: lastY(doc) + 7,
    head: [["Planned materials", "Quantity", "Unit"]],
    body: materials.filter((m) => m.quantity > 0).map((m) => [m.name, formatNumber(m.quantity, 2), m.unit]),
    theme: "grid",
    margin: { left: MARGIN, right: MARGIN },
    headStyles: { fillColor: NAVY, fontSize: 9 },
    styles: { fontSize: 8.5, cellPadding: 1.6 },
    columnStyles: { 1: { halign: "right", cellWidth: 35 }, 2: { cellWidth: 40 } },
  });

  const notes: [string, string][] = [];
  if (d.projectType !== "interior") {
    notes.push(["Included", INCLUDED], ["Not included", NOT_INCLUDED]);
  }
  if (isExtension(d)) {
    notes.push([
      "Existing building",
      "Subject to a structural engineer confirming that the existing foundation, columns and slab can carry the new floors.",
    ]);
  }
  notes.push(["Note", "This is a budget estimate. Quantities are approximate; the final price follows the site visit, drawings and agreed specification."]);
  autoTable(doc, {
    startY: lastY(doc) + 7,
    body: notes,
    theme: "plain",
    rowPageBreak: "avoid",
    margin: { left: MARGIN, right: MARGIN },
    styles: { fontSize: 8.5, cellPadding: { top: 1.5, bottom: 1.5, left: 0, right: 2 }, textColor: 70 },
    columnStyles: { 0: { cellWidth: 32, fontStyle: "bold", textColor: NAVY } },
  });
  return doc;
}

function expenseRows({ details, summary: s }: Exportable): [string, number][] {
  const rows: [string, number][] = [
    ["Materials", s.materialTotal],
    [`Wastage (${s.wastage}%)`, (s.materialTotal * s.wastage) / 100],
    ["Labour", s.labourCost],
    ["Transport", s.transportation],
  ];
  if (isExtension(details)) rows.push(["Existing building work", s.existingWork ?? 0]);
  rows.push(["Miscellaneous", s.miscellaneous]);
  return rows;
}

/** For Velon only: rates, expenses and profit. */
export function buildInternalReport(e: Exportable, logo: string | null) {
  const doc = startDocument(e, "Internal Cost Report - do not send to client", logo);
  autoTable(doc, {
    startY: lastY(doc) + 5,
    head: [["Material", "Category", "Qty", "Unit", "Rate (Rs.)", "Amount (Rs.)"]],
    body: e.materials.map((m) => [
      m.name, m.category, formatNumber(m.quantity, 2), m.unit, formatNumber(m.rate, 2), formatNumber(m.quantity * m.rate),
    ]),
    theme: "grid",
    margin: { left: MARGIN, right: MARGIN },
    headStyles: { fillColor: NAVY, fontSize: 9 },
    styles: { fontSize: 8, cellPadding: 1.6 },
    columnStyles: { 2: { halign: "right" }, 4: { halign: "right" }, 5: { halign: "right" } },
  });

  const expenses = expenseRows(e);
  const rows: [string, string][] = [
    ...expenses.map(([label, value]) => [label, rs(value)] as [string, string]),
    ["Total expenses", rs(getExpenses(e))],
    ["Client price", rs(getProposalValue(e))],
    [isLabourMissing(e) ? "Balance (labour NOT entered)" : "Projected profit", rs(getProfit(e))],
  ];
  addTotals(doc, rows, [expenses.length, rows.length - 1], lastY(doc) + 6);
  return doc;
}

export function exportExcel(e: Exportable) {
  const rows: (string | number)[][] = [
    ["VELON CONSTRUCTIONS - INTERNAL COST SHEET"],
    ["Project", e.details.projectName],
    ["Client", e.details.clientName],
    ["Floors", floorsLabel(e.details)],
    ["Area (sq.ft)", e.details.builtUpArea],
    [],
    ["Material", "Category", "Quantity", "Unit", "Rate", "Amount"],
    ...e.materials.map((m) => [m.name, m.category, m.quantity, m.unit, m.rate, Math.round(m.quantity * m.rate)]),
    [],
    ...expenseRows(e).map(([label, value]) => [label, "", "", "", "", Math.round(value)]),
    ["Total expenses", "", "", "", "", getExpenses(e)],
    ["Client price", "", "", "", "", getProposalValue(e)],
    [isLabourMissing(e) ? "Balance (labour NOT entered)" : "Projected profit", "", "", "", "", getProfit(e)],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 30 }, { wch: 16 }, { wch: 10 }, { wch: 14 }, { wch: 10 }, { wch: 14 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "BOQ");
  XLSX.writeFile(book, `${fileBase(e)}_Internal_BOQ.xlsx`);
}
