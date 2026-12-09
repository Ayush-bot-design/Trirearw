import { isBefore, isAfter, isSameDay, parseISO, startOfDay, endOfDay } from "date-fns";
import { Invoice, Student } from "../types";

export type ComputedInvoiceStatus = "Paid" | "Partial" | "Overdue" | "Upcoming" | "Canceled";

/**
 * Enterprise-grade status calculator for invoices.
 * Unifies logic across Dashboard, Fees, and Ledger.
 */
export function getComputedInvoiceStatus(
  invoice: Invoice,
  studentStatus?: string
): ComputedInvoiceStatus {
  const isDeactive = studentStatus === "Deactive" || studentStatus === "Graduated" || studentStatus === "Inactive";
  if (invoice.status === "Canceled") return "Canceled";

  const amountPaid = Number(invoice.amountPaid || 0);
  const originalAmount = Number(invoice.amount || 0);
  const hasNetAmount = invoice.netAmount !== undefined && invoice.netAmount !== null;
  const effectiveTotal = hasNetAmount ? Math.max(0, Number(invoice.netAmount)) : originalAmount;
  
  // 1. Paid check (Math-based against post-discount net amount)
  if ((effectiveTotal > 0 && amountPaid >= effectiveTotal) || (hasNetAmount && effectiveTotal === 0 && originalAmount > 0)) {
    return "Paid";
  }
  
  // 2. Canceled check for deactive students with no payments
  if (isDeactive && amountPaid === 0) {
    return "Canceled";
  }

  // 3. Partial check
  if (amountPaid > 0 && amountPaid < effectiveTotal) {
    return "Partial";
  }

  // 4. Date-based Overdue check
  const now = new Date();
  const today = startOfDay(now);
  
  let dueDate: Date;
  try {
    dueDate = parseISO(invoice.dueDate);
    if (isNaN(dueDate.getTime())) {
      dueDate = new Date(invoice.dueDate);
    }
  } catch (e) {
    dueDate = new Date(invoice.dueDate);
  }

  const isPastDue = isBefore(dueDate, today);
  const isDueToday = isSameDay(dueDate, today);

  // An invoice is Overdue if it's past due or due today and not paid
  if (isPastDue || isDueToday) {
    return "Overdue";
  }

  return "Upcoming";
}

/**
 * Checks if an invoice is overdue based on current time.
 */
export function isInvoiceOverdue(invoice: Invoice): boolean {
  const status = getComputedInvoiceStatus(invoice, invoice.studentStatus);
  return status === "Overdue" || status === "Partial";
}
