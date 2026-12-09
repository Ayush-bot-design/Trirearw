import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Download, Printer, RotateCcw, Check, Share2 } from "lucide-react";
import { PrinterPhase } from "./ThermalPrinterHead";

interface ReceiptSuccessStatusProps {
  phase: PrinterPhase;
  printProgress: number;
  reducedMotion?: boolean;
  onDownload: () => void;
  onReprint: () => void;
  onClose: () => void;
  onViewOfficialReceipt?: () => void;
}

export function ReceiptSuccessStatus({
  phase,
  printProgress,
  reducedMotion = false,
  onDownload,
  onReprint,
  onClose,
  onViewOfficialReceipt,
}: ReceiptSuccessStatusProps) {
  const [downloaded, setDownloaded] = useState(false);

  const handleDownloadClick = () => {
    onDownload();
    setDownloaded(true);
    setTimeout(() => setDownloaded(false), 2400);
  };

  const transition = reducedMotion
    ? { duration: 0.2 }
    : { type: "spring" as const, stiffness: 360, damping: 28, mass: 0.85 };

  return (
    <div className="w-full max-w-[392px] mx-auto mt-6 text-center min-h-[146px] flex flex-col items-center justify-start">
      <AnimatePresence mode="wait">
        {/* Scene 1 — Initial State */}
        {phase === "initial" && (
          <motion.div
            key="status-initial"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
            transition={transition}
            className="flex flex-col items-center"
          >
            <h3 className="text-[21px] sm:text-[23px] font-bold tracking-[-0.025em] text-neutral-900">
              Generating your invoice...
            </h3>
            <p className="mt-1.5 text-[13.5px] text-neutral-500">
              Preparing thermal printer and verifying payment details
            </p>
            <div className="mt-4 w-44 h-1.5 rounded-full bg-neutral-100 overflow-hidden">
              <motion.div
                className="h-full rounded-full"
                style={{
                  background: "linear-gradient(90deg, #D4B07A, #B38144, #D4B07A)",
                }}
                initial={{ x: "-100%" }}
                animate={{ x: "100%" }}
                transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
              />
            </div>
          </motion.div>
        )}

        {/* Scene 2 & 3 — Receipt Printing */}
        {phase === "printing" && (
          <motion.div
            key="status-printing"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
            transition={transition}
            className="flex flex-col items-center"
          >
            <h3 className="text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-neutral-900">
              Generating your invoice...
            </h3>
            <p className="mt-1 text-[13.5px] text-neutral-500">
              Printing itemized receipt — please hold on
            </p>

            {/* Warm Champagne-Tinted Live Printing Indicator Pill */}
            <div
              className="mt-4 inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full border text-[13px] font-semibold text-neutral-800 shadow-[0_6px_18px_-6px_rgba(140,100,45,0.22)]"
              style={{
                background:
                  "linear-gradient(180deg, #FBF8F1 0%, #F2E8D5 100%)",
                borderColor: "rgba(186, 135, 72, 0.35)",
              }}
            >
              <motion.span
                animate={reducedMotion ? {} : { y: [0, -1.2, 0.8, 0] }}
                transition={{ duration: 0.28, repeat: Infinity }}
              >
                <Printer className="h-4 w-4 text-amber-800" />
              </motion.span>
              <span>Printing...</span>
              <span className="font-mono text-[11.5px] text-amber-900/75 tabular-nums ml-0.5">
                {Math.min(99, Math.round(printProgress * 100))}%
              </span>
            </div>
          </motion.div>
        )}

        {/* Scene 4 — Printing Completed */}
        {phase === "completed" && (
          <motion.div
            key="status-completed"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 12, scale: reducedMotion ? 1 : 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : -8 }}
            transition={transition}
            className="flex flex-col items-center"
          >
            {/* Animated Success Checkmark */}
            <motion.div
              initial={{ scale: reducedMotion ? 1 : 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 420, damping: 24 }}
              className="mb-2.5 h-11 w-11 rounded-full bg-emerald-50 border border-emerald-200/80 flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(16,185,129,0.32)]"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-5 w-5 text-emerald-600"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <motion.path
                  d="M5 13l4 4L19 7"
                  initial={{ pathLength: reducedMotion ? 1 : 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                />
              </svg>
            </motion.div>

            <h3 className="text-[23px] sm:text-[26px] font-bold tracking-[-0.03em] text-neutral-900 leading-tight">
              Payment Successful
            </h3>
            <p className="mt-1.5 text-[14px] text-neutral-500">
              You&apos;re all set — your invoice is ready!
            </p>
          </motion.div>
        )}

        {/* Scene 5a — Cutting & Tearing in Progress */}
        {phase === "cutting" && (
          <motion.div
            key="status-cutting"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : -6 }}
            transition={transition}
            className="flex flex-col items-center"
          >
            <h3 className="text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] text-neutral-900">
              Receipt Cut &amp; Torn
            </h3>
            <p className="mt-1 text-[13.5px] text-neutral-500">
              Finalizing your digital invoice copy...
            </p>
          </motion.div>
        )}

        {/* Scene 5b — Final Ready State */}
        {phase === "ready" && (
          <motion.div
            key="status-ready"
            initial={{ opacity: 0, y: reducedMotion ? 0 : 14, scale: reducedMotion ? 1 : 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={transition}
            className="flex flex-col items-center w-full"
          >
            <motion.div
              initial={{ scale: reducedMotion ? 1 : 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 400, damping: 24 }}
              className="mb-3 h-12 w-12 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center shadow-[0_10px_24px_-6px_rgba(16,185,129,0.28)]"
            >
              <Check className="h-6 w-6 text-emerald-600 stroke-[2.6]" />
            </motion.div>

            <h3 className="text-[23px] sm:text-[26px] font-bold tracking-[-0.03em] text-neutral-900 leading-tight">
              Invoice Generated Successfully
            </h3>
            <p className="mt-1.5 text-[14px] text-neutral-500">
              Your receipt is ready to download.
            </p>

            {/* Primary & Secondary Action Controls */}
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-2.5 w-full">
              <button
                type="button"
                onClick={handleDownloadClick}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-[13.5px] font-semibold text-white bg-neutral-900 hover:bg-neutral-800 active:scale-[0.97] transition-all duration-150 shadow-[0_12px_24px_-8px_rgba(15,23,42,0.42)] cursor-pointer whitespace-nowrap"
              >
                {downloaded ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span>Invoice Downloaded</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>Download Invoice</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onReprint}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-[13.5px] font-semibold text-neutral-800 border active:scale-[0.97] transition-all duration-150 cursor-pointer whitespace-nowrap"
                style={{
                  background: "linear-gradient(180deg, #FBF8F1 0%, #F1E5CE 100%)",
                  borderColor: "rgba(186, 135, 72, 0.38)",
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 text-amber-900" />
                <span>Reprint Receipt</span>
              </button>
            </div>

            <div className="mt-3.5 flex items-center justify-center gap-4">
              {onViewOfficialReceipt && (
                <button
                  type="button"
                  onClick={onViewOfficialReceipt}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-amber-800 hover:text-amber-950 transition-colors cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  Official Receipt &amp; WhatsApp
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="text-[12.5px] font-medium text-neutral-400 hover:text-neutral-700 transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
