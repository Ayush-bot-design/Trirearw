import { jsPDF } from "jspdf";

export interface ThermalInvoiceItem {
  id?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  /** Optional sign indicator for discounts/scholarships */
  isDiscount?: boolean;
}

export interface ThermalInvoiceData {
  transactionId: string;
  invoiceId?: string;
  /** ISO date string or human-readable date */
  date: string;
  /** Defaults to "INVOICE PAID" */
  status?: string;
  /** Defaults to "₹" */
  currencySymbol?: string;
  /** Defaults to "en-IN" */
  locale?: string;
  instituteName?: string;
  studentName?: string;
  studentId?: string;
  batchName?: string;
  paymentMethod?: string;
  items: ThermalInvoiceItem[];
  /** Percentage tax rate (e.g. 0, 5, 18). Defaults to 0 */
  taxRate?: number;
  /** Optional explicit override if tax is precomputed; otherwise computed strictly from subtotal * taxRate / 100 */
  footerMessage?: string;
}

export interface ComputedInvoiceTotals {
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
}

/**
 * Mathematically strict subtotal, tax, and total calculation rounded to 2 decimal places.
 */
export function computeInvoiceTotals(data: ThermalInvoiceData): ComputedInvoiceTotals {
  const rawSubtotal = data.items.reduce((acc, item) => {
    const qty = Number(item.quantity) || 1;
    const price = Number(item.unitPrice) || 0;
    const lineTotal = item.isDiscount ? -Math.abs(qty * price) : qty * price;
    return acc + lineTotal;
  }, 0);

  const subtotal = Math.round(rawSubtotal * 100) / 100;
  const taxRate = Math.max(0, Number(data.taxRate ?? 0));
  const taxAmount = Math.round((subtotal * (taxRate / 100)) * 100) / 100;
  const total = Math.round((subtotal + taxAmount) * 100) / 100;

  return { subtotal, taxRate, taxAmount, total };
}

/**
 * Formats currency cleanly with 2 decimal places and proper locale grouping.
 */
export function formatThermalCurrency(
  amount: number,
  currencySymbol = "₹",
  locale = "en-IN"
): string {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const formatted = absAmount.toLocaleString(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? "-" : ""}${currencySymbol}${formatted}`;
}

/**
 * Formats an ISO or standard date into uppercase ordinal style: e.g. "19TH NOVEMBER 2026"
 */
export function formatOrdinalReceiptDate(dateInput?: string | Date): string {
  const parsed = dateInput ? new Date(dateInput) : new Date();
  if (isNaN(parsed.getTime())) {
    return typeof dateInput === "string" ? dateInput.toUpperCase() : "TODAY";
  }

  const day = parsed.getDate();
  const suffix =
    day % 10 === 1 && day !== 11
      ? "ST"
      : day % 10 === 2 && day !== 12
      ? "ND"
      : day % 10 === 3 && day !== 13
      ? "RD"
      : "TH";

  const month = parsed
    .toLocaleString("en-US", { month: "long" })
    .toUpperCase();
  const year = parsed.getFullYear();

  return `${day}${suffix} ${month} ${year}`;
}

/**
 * Generates deterministic bar widths for both SVG and PDF vector barcode rendering.
 */
export function generateBarcodePattern(seed: string): number[] {
  const cleanSeed = (seed || "TXN-00000000").toUpperCase();
  const widths: number[] = [2, 1, 1, 2, 1, 3]; // Start guard

  let hash = 2166136261;
  for (let i = 0; i < cleanSeed.length; i++) {
    hash ^= cleanSeed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  // Generate 54 alternating bar/space modules
  for (let i = 0; i < 54; i++) {
    hash ^= (hash << 13);
    hash ^= (hash >>> 17);
    hash ^= (hash << 5);
    const val = Math.abs(hash + i * 31) % 10;
    if (val < 4) widths.push(1);
    else if (val < 7) widths.push(2);
    else if (val < 9) widths.push(3);
    else widths.push(4);
  }

  widths.push(2, 1, 1, 2, 1, 2); // End guard
  return widths;
}

/**
 * Generates and downloads a crisp, high-resolution thermal-styled PDF invoice
 * populated strictly with the real dynamic invoice data.
 */
export function downloadThermalInvoicePdf(data: ThermalInvoiceData): void {
  const totals = computeInvoiceTotals(data);
  const currencyLabel = data.currencySymbol === "$" ? "$" : "INR ";
  const locale = data.locale || "en-IN";
  const formatPdfMoney = (val: number) => {
    const sign = val < 0 ? "-" : "";
    return `${sign}${currencyLabel}${Math.abs(val).toLocaleString(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const paperWidth = 92; // mm (80mm+ premium wide thermal roll)
  const itemRowsHeight = Math.max(1, data.items.length) * 9;
  const paperHeight = Math.max(158, 128 + itemRowsHeight);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [paperWidth, paperHeight],
  });

  // Subtle warm off-white thermal paper background
  doc.setFillColor(253, 252, 250);
  doc.rect(0, 0, paperWidth, paperHeight, "F");

  // Top gold accent strip
  doc.setFillColor(186, 135, 72);
  doc.rect(0, 0, paperWidth, 2.2, "F");

  let y = 12;
  const left = 8;
  const right = paperWidth - 8;

  // Institute header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(140, 102, 52);
  doc.text((data.instituteName || "TRIYUGA CLASSES").toUpperCase(), left, y);
  y += 8;

  // Prominent Total Payable Amount
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.setTextColor(26, 26, 26);
  doc.text(formatPdfMoney(totals.total), left, y);
  y += 5.5;

  // Date & Paid Status
  doc.setFont("courier", "bold");
  doc.setFontSize(7.5);
  doc.setTextColor(120, 125, 135);
  const dateLabel = formatOrdinalReceiptDate(data.date);
  doc.text(`${dateLabel} | ${(data.status || "INVOICE PAID").toUpperCase()}`, left, y);
  y += 5.5;

  // Student & Payment Metadata
  if (data.studentName || data.paymentMethod) {
    doc.setFont("courier", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(90, 95, 105);
    if (data.studentName) {
      doc.text(`STUDENT: ${data.studentName.slice(0, 32)}`, left, y);
      y += 4;
    }
    const subMeta = [
      data.batchName ? `BATCH: ${data.batchName}` : null,
      data.paymentMethod ? `MODE: ${data.paymentMethod}` : null,
    ]
      .filter(Boolean)
      .join(" | ");
    if (subMeta) {
      doc.text(subMeta.slice(0, 42), left, y);
      y += 4;
    }
  }

  // Dashed divider
  doc.setDrawColor(210, 212, 218);
  doc.setLineDashPattern([1.2, 1.2], 0);
  doc.line(left, y, right, y);
  y += 6.5;

  // Itemized breakdown
  doc.setFont("courier", "normal");
  doc.setFontSize(8);
  doc.setTextColor(35, 38, 45);
  data.items.forEach((item) => {
    const qty = Number(item.quantity) || 1;
    const lineAmt = item.isDiscount
      ? -Math.abs(qty * Number(item.unitPrice || 0))
      : qty * Number(item.unitPrice || 0);
    const label = `${qty}X ${item.name}`;
    const wrapped = doc.splitTextToSize(label, 48);
    doc.text(wrapped[0], left, y);
    doc.text(formatPdfMoney(lineAmt), right, y, { align: "right" });
    y += 6.2;
    if (wrapped.length > 1) {
      doc.setFontSize(7.2);
      doc.setTextColor(100, 105, 115);
      doc.text(wrapped[1], left + 4, y - 2);
      doc.setFontSize(8);
      doc.setTextColor(35, 38, 45);
      y += 3.5;
    }
  });

  // Dashed divider
  y += 1.5;
  doc.line(left, y, right, y);
  y += 6.5;

  // Subtotal & Tax
  doc.setFont("courier", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(100, 106, 118);
  doc.text("Subtotal", left, y);
  doc.text(formatPdfMoney(totals.subtotal), right, y, { align: "right" });
  y += 5.5;

  doc.text(`Tax (${totals.taxRate}%)`, left, y);
  doc.text(formatPdfMoney(totals.taxAmount), right, y, { align: "right" });
  y += 5;

  // Solid divider
  doc.setLineDashPattern([], 0);
  doc.setDrawColor(200, 204, 212);
  doc.line(left, y, right, y);
  y += 7;

  // Final TOTAL
  doc.setFont("courier", "bold");
  doc.setFontSize(10);
  doc.setTextColor(20, 22, 28);
  doc.text("TOTAL", left, y);
  doc.text(formatPdfMoney(totals.total), right, y, { align: "right" });
  y += 11;

  // Footer message
  doc.setFont("courier", "bold");
  doc.setFontSize(8);
  doc.setTextColor(90, 95, 105);
  doc.text((data.footerMessage || "HAVE A NICE DAY!").toUpperCase(), paperWidth / 2, y, {
    align: "center",
  });
  y += 4;

  // Vector Barcode
  const pattern = generateBarcodePattern(data.transactionId);
  const totalModules = pattern.reduce((a, b) => a + b, 0);
  const barcodeWidth = 58;
  const unitW = barcodeWidth / totalModules;
  let bx = (paperWidth - barcodeWidth) / 2;
  doc.setFillColor(35, 38, 44);
  pattern.forEach((w, idx) => {
    if (idx % 2 === 0) {
      doc.rect(bx, y, w * unitW, 12, "F");
    }
    bx += w * unitW;
  });
  y += 16;

  // Transaction ID
  doc.setFont("courier", "normal");
  doc.setFontSize(7.2);
  doc.setTextColor(130, 136, 148);
  doc.text(data.transactionId, paperWidth / 2, y, { align: "center" });

  const safeId = (data.transactionId || "INVOICE").replace(/[^a-zA-Z0-9-_]/g, "_");
  doc.save(`Invoice_${safeId}.pdf`);
}
