import { useState, useEffect, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { X, FastForward } from "lucide-react";
import { ThermalInvoiceData, downloadThermalInvoicePdf } from "./types";
import { ThermalPrinterHead, PrinterPhase } from "./ThermalPrinterHead";
import { ThermalReceiptPaper } from "./ThermalReceiptPaper";
import { ReceiptSuccessStatus } from "./ReceiptSuccessStatus";

interface ThermalInvoiceModalProps {
  open: boolean;
  data: ThermalInvoiceData | null;
  onClose: () => void;
  /** Optional custom download override; defaults to real thermal PDF generator */
  onDownloadInvoice?: (data: ThermalInvoiceData) => void;
  /** Optional callback to open existing official receipt / WhatsApp share dialog */
  onViewOfficialReceipt?: () => void;
}

export function ThermalInvoiceModal({
  open,
  data,
  onClose,
  onDownloadInvoice,
  onViewOfficialReceipt,
}: ThermalInvoiceModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const reducedMotion = Boolean(prefersReducedMotion);

  const [phase, setPhase] = useState<PrinterPhase>("initial");
  const [printProgress, setPrintProgress] = useState<number>(0);
  const [replayCount, setReplayCount] = useState<number>(0);
  const timersRef = useRef<number[]>([]);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  // Synchronized 5-scene animation timeline
  useEffect(() => {
    clearAllTimers();

    if (!open || !data) {
      setPhase("initial");
      setPrintProgress(0);
      return;
    }

    if (reducedMotion) {
      // Accessibility fallback: gentle cross-fade straight to completed then ready
      setPhase("completed");
      setPrintProgress(1);
      const tReady = window.setTimeout(() => {
        setPhase("ready");
      }, 1200);
      timersRef.current.push(tReady);
      return () => clearAllTimers();
    }

    // Scene 1: Initial state — stationary printer entrance (750ms)
    setPhase("initial");
    setPrintProgress(0);

    const tStartPrint = window.setTimeout(() => {
      // Scene 2 & 3: Thermal paper begins rolling out smoothly (handled by ThermalReceiptPaper)
      setPhase("printing");
    }, 750);

    timersRef.current.push(tStartPrint);

    return () => clearAllTimers();
  }, [open, data, replayCount, reducedMotion, clearAllTimers]);

  // Called by ThermalReceiptPaper the instant the paper finishes printing (Scene 3 -> Scene 4 -> Scene 5)
  const handlePrintComplete = useCallback(() => {
    clearAllTimers();
    // Scene 4: Printing completed — hold complete receipt & show "Payment Successful" for ~1.85s
    setPhase("completed");

    const tCut = window.setTimeout(() => {
      // Scene 5a: Activate cutter & realistic tear/drop away (~1.18s)
      setPhase("cutting");

      const tReady = window.setTimeout(() => {
        // Scene 5b: Final state — "Invoice Generated Successfully" + Download Invoice
        setPhase("ready");
      }, 1180);

      timersRef.current.push(tReady);
    }, 1850);

    timersRef.current.push(tCut);
  }, [clearAllTimers]);

  const handleReprint = useCallback(() => {
    clearAllTimers();
    setReplayCount((prev) => prev + 1);
  }, [clearAllTimers]);

  const handleSkipToReady = useCallback(() => {
    clearAllTimers();
    setPrintProgress(1);
    setPhase("ready");
  }, [clearAllTimers]);

  const handleDownload = useCallback(() => {
    if (!data) return;
    if (onDownloadInvoice) {
      onDownloadInvoice(data);
    } else {
      downloadThermalInvoicePdf(data);
    }
  }, [data, onDownloadInvoice]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && data && (
        <motion.div
          key="thermal-invoice-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Invoice Generation Thermal Receipt"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.16 : 0.24, ease: "easeOut" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[200] flex items-center justify-center p-4 sm:p-6 bg-slate-950/40 backdrop-blur-[6px]"
        >
          {/* Floating Premium White Modal Card (Does NOT take over entire screen) */}
          <motion.div
            key={`card-${replayCount}`}
            layout={!reducedMotion}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.94, y: 18 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.95, y: 10 }
            }
            transition={
              reducedMotion
                ? { duration: 0.18 }
                : { type: "spring", stiffness: 360, damping: 30, mass: 0.85 }
            }
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[448px] max-h-[90vh] overflow-y-auto overflow-x-hidden rounded-[28px] border border-neutral-200/85 px-5 sm:px-7 pt-6 pb-7 shadow-[0_32px_80px_-18px_rgba(15,23,42,0.34),0_8px_24px_-6px_rgba(15,23,42,0.12)]"
            style={{
              background:
                "radial-gradient(circle at 50% 0%, #FFFFFF 0%, #FDFCFA 68%, #F8F6F2 100%)",
            }}
          >
            {/* Top-right Card Controls (Skip + Close) */}
            <div className="absolute top-4 right-4 z-30 flex items-center gap-1.5">
              {phase !== "ready" && (
                <button
                  type="button"
                  onClick={handleSkipToReady}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11.5px] font-medium text-neutral-500 hover:text-neutral-900 bg-neutral-100/80 hover:bg-neutral-200/75 transition-colors cursor-pointer"
                >
                  <FastForward className="h-3 w-3" />
                  <span>Skip</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close invoice screen"
                className="h-8 w-8 rounded-full flex items-center justify-center text-neutral-400 hover:text-neutral-900 bg-neutral-100/80 hover:bg-neutral-200/75 active:scale-95 transition-all cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Centered Composition inside the Floating Card */}
            <div className="w-full flex flex-col items-center">
              {/* Minimal Studio Header */}
              <div className="text-center mb-5 pt-1 select-none">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-amber-800/75 mb-1">
                  {data.instituteName || "Triyuga Classes"}
                </p>
                <h2 className="text-[24px] sm:text-[26px] font-bold tracking-[-0.03em] text-neutral-900 leading-tight">
                  Digital Receipt
                </h2>
              </div>

              {/* Layered Printer + Physically Connected Emerging Paper */}
              <div className="relative w-full flex flex-col items-center">
                <ThermalPrinterHead phase={phase} reducedMotion={reducedMotion} />

                <ThermalReceiptPaper
                  data={data}
                  phase={phase}
                  reducedMotion={reducedMotion}
                  onPrintProgress={setPrintProgress}
                  onPrintComplete={handlePrintComplete}
                />
              </div>

              {/* Synchronized Status Headings, Checkmark & Functional Download Actions */}
              <ReceiptSuccessStatus
                phase={phase}
                printProgress={printProgress}
                reducedMotion={reducedMotion}
                onDownload={handleDownload}
                onReprint={handleReprint}
                onClose={onClose}
                onViewOfficialReceipt={onViewOfficialReceipt}
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
