import { useMemo } from "react";
import {
  ThermalInvoiceData,
  computeInvoiceTotals,
  formatOrdinalReceiptDate,
  formatThermalCurrency,
} from "./types";
import { ReceiptBarcode } from "./ReceiptBarcode";

interface InvoiceContentProps {
  data: ThermalInvoiceData;
}

export function InvoiceContent({ data }: InvoiceContentProps) {
  const totals = useMemo(() => computeInvoiceTotals(data), [data]);
  const currency = data.currencySymbol || "₹";
  const locale = data.locale || "en-IN";
  const formattedDate = useMemo(
    () => formatOrdinalReceiptDate(data.date),
    [data.date]
  );

  return (
    <div className="relative px-6 pt-6 pb-7 text-neutral-800 select-text">
      {/* Invoice Header */}
      <div className="mb-4">
        {data.instituteName && (
          <p className="font-mono text-[9.5px] font-semibold uppercase tracking-[0.22em] text-amber-800/75 mb-1">
            {data.instituteName}
          </p>
        )}

        <div className="text-[29px] sm:text-[32px] font-bold tracking-[-0.03em] leading-none text-neutral-900 tabular-nums">
          {formatThermalCurrency(totals.total, currency, locale)}
        </div>

        <p className="mt-2 font-mono text-[10.5px] font-medium tracking-[0.06em] text-neutral-400 uppercase">
          {formattedDate} <span className="mx-1 text-neutral-300">|</span>{" "}
          <span className="text-neutral-500 font-semibold">
            {(data.status || "INVOICE PAID").toUpperCase()}
          </span>
        </p>

        {(data.studentName || data.paymentMethod) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-neutral-500">
            {data.studentName && (
              <span className="truncate max-w-[200px] font-medium text-neutral-600">
                {data.studentName}
              </span>
            )}
            {data.studentName && data.paymentMethod && (
              <span className="text-neutral-300">•</span>
            )}
            {data.paymentMethod && (
              <span className="uppercase tracking-wider text-neutral-500">
                {data.paymentMethod}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Perforated Dashed Divider */}
      <div className="border-t border-dashed border-neutral-200/90 my-3.5" />

      {/* Itemized Breakdown */}
      <div className="space-y-2.5 font-mono text-[11.5px] leading-snug text-neutral-700">
        {data.items.map((item, idx) => {
          const qty = Number(item.quantity) || 1;
          const lineTotal = item.isDiscount
            ? -Math.abs(qty * (Number(item.unitPrice) || 0))
            : qty * (Number(item.unitPrice) || 0);

          return (
            <div
              key={item.id || `${item.name}-${idx}`}
              className="flex items-start justify-between gap-3"
            >
              <div className="flex-1 min-w-0 pr-1">
                <span className="font-semibold text-neutral-800 mr-1.5 tabular-nums">
                  {qty}X
                </span>
                <span className="text-neutral-700 break-words">{item.name}</span>
              </div>
              <span
                className={`shrink-0 font-semibold tabular-nums ${
                  item.isDiscount ? "text-emerald-700" : "text-neutral-800"
                }`}
              >
                {formatThermalCurrency(lineTotal, currency, locale)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Perforated Dashed Divider */}
      <div className="border-t border-dashed border-neutral-200/90 my-3.5" />

      {/* Payment Summary */}
      <div className="space-y-2 font-mono text-[11.5px] text-neutral-500">
        <div className="flex items-center justify-between">
          <span>Subtotal</span>
          <span className="tabular-nums text-neutral-600">
            {formatThermalCurrency(totals.subtotal, currency, locale)}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span>Tax ({totals.taxRate}%)</span>
          <span className="tabular-nums text-neutral-600">
            {formatThermalCurrency(totals.taxAmount, currency, locale)}
          </span>
        </div>

        {/* Crisp Solid Divider */}
        <div className="border-t border-neutral-200 my-2.5 pt-2.5 flex items-center justify-between text-[13px] font-bold text-neutral-900">
          <span className="tracking-[0.06em]">TOTAL</span>
          <span className="tabular-nums">
            {formatThermalCurrency(totals.total, currency, locale)}
          </span>
        </div>
      </div>

      {/* Receipt Footer */}
      <div className="mt-6 pt-1 flex flex-col items-center">
        <p className="font-mono text-[11px] font-semibold tracking-[0.14em] text-neutral-600 uppercase mb-2.5">
          {data.footerMessage || "HAVE A NICE DAY!"}
        </p>
        <ReceiptBarcode value={data.transactionId} />
      </div>
    </div>
  );
}
