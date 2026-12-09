import { useLayoutEffect, useRef, useState } from "react";
import { motion, useMotionValue, useTransform, animate } from "motion/react";
import { ThermalInvoiceData } from "./types";
import { InvoiceContent } from "./InvoiceContent";
import { PrinterPhase } from "./ThermalPrinterHead";

interface ThermalReceiptPaperProps {
  data: ThermalInvoiceData;
  phase: PrinterPhase;
  reducedMotion?: boolean;
  onPrintProgress?: (progress: number) => void;
  onPrintComplete?: () => void;
}

/**
 * Generates an SVG serrated / zigzag perforated path across a 340px width.
 */
function buildZigzagPath(width = 340, teeth = 34, toothHeight = 7, inverted = false): string {
  const step = width / teeth;
  if (!inverted) {
    // Bottom serrated edge: flat top at y=0, zigzag peaks along bottom y=toothHeight
    let d = `M 0 0 L ${width} 0 L ${width} 0`;
    // Wait: fill from top y=0 down to zigzag points at y=toothHeight and y=0
    d = `M 0 0`;
    for (let i = 0; i < teeth; i++) {
      const midX = i * step + step / 2;
      const endX = (i + 1) * step;
      d += ` L ${midX.toFixed(2)} ${toothHeight} L ${endX.toFixed(2)} 0`;
    }
    d += ` Z`;
    return d;
  } else {
    // Top serrated tear edge: flat bottom at y=toothHeight, zigzag peaks along top y=0
    let d = `M 0 ${toothHeight}`;
    for (let i = 0; i < teeth; i++) {
      const midX = i * step + step / 2;
      const endX = (i + 1) * step;
      d += ` L ${midX.toFixed(2)} 0 L ${endX.toFixed(2)} ${toothHeight}`;
    }
    d += ` Z`;
    return d;
  }
}

const BOTTOM_ZIGZAG_PATH = buildZigzagPath(340, 34, 7, false);
const TOP_ZIGZAG_PATH = buildZigzagPath(340, 34, 6, true);

export function ThermalReceiptPaper({
  data,
  phase,
  reducedMotion = false,
  onPrintProgress,
  onPrintComplete,
}: ThermalReceiptPaperProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [paperHeight, setPaperHeight] = useState<number>(430);
  const progress = useMotionValue(0);

  // Measure the real dynamic height of the invoice receipt so any number of items animates cleanly
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.height > 100) {
        setPaperHeight(Math.ceil(rect.height));
      }
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [data]);

  // Drive synchronized 60fps progress animation for bottom-first thermal printing
  useLayoutEffect(() => {
    if (reducedMotion) {
      if (phase === "initial") {
        progress.set(0);
      } else {
        progress.set(1);
        if (onPrintProgress) onPrintProgress(1);
      }
      return;
    }

    if (phase === "initial") {
      progress.set(0);
      if (onPrintProgress) onPrintProgress(0);
      return;
    }

    if (phase === "printing") {
      progress.set(0);

      // Multi-keyframe stepped thermal roller feel: continuous 60fps motion with natural physical paper feed cadence
      const controls = animate(
        progress,
        [0, 0.14, 0.28, 0.43, 0.59, 0.76, 0.91, 1],
        {
          duration: 3.15,
          times: [0, 0.13, 0.27, 0.42, 0.58, 0.75, 0.9, 1],
          ease: [
            [0.25, 0.85, 0.35, 1],
            [0.3, 0.8, 0.35, 1],
            [0.28, 0.82, 0.36, 1],
            [0.26, 0.84, 0.34, 1],
            [0.25, 0.85, 0.35, 1],
            [0.24, 0.86, 0.35, 1],
            [0.22, 1, 0.36, 1],
          ],
          onUpdate: (latest) => {
            if (onPrintProgress) onPrintProgress(latest);
          },
          onComplete: () => {
            if (onPrintProgress) onPrintProgress(1);
            if (onPrintComplete) onPrintComplete();
          },
        }
      );

      return () => controls.stop();
    }

    if (phase === "completed" || phase === "cutting") {
      progress.set(1);
    }
  }, [phase, reducedMotion, progress, onPrintProgress, onPrintComplete]);

  // Synchronized clipping height and vertical paper translation (bottom emerges first!)
  const clipHeight = useTransform(progress, (p) => Math.max(0, p * (paperHeight + 16)));
  const paperTranslateY = useTransform(progress, (p) => -(1 - p) * paperHeight);
  const paperOpacity = useTransform(progress, [0, 0.04, 1], [0.4, 1, 1]);

  const isCutting = phase === "cutting";
  const isReady = phase === "ready";
  const isPrinting = phase === "printing";

  // In reduced motion mode, keep receipt cleanly visible in completed/ready states
  if (isReady && !reducedMotion) {
    return <div className="h-4" aria-hidden="true" />;
  }

  return (
    <div
      className="relative z-10 w-full max-w-[344px] mx-auto -mt-[4px]"
      style={{ perspective: "1000px" }}
    >
      {/* Overflow Clipping Mask strictly anchored at the thermal printer's exit slot */}
      <motion.div
        className={`relative w-full ${isCutting ? "overflow-visible" : "overflow-hidden"}`}
        style={{
          height: reducedMotion
            ? phase === "initial"
              ? 0
              : paperHeight + 14
            : isCutting
            ? paperHeight + 14
            : clipHeight,
        }}
      >
        {/* Outer wrapper handles Scene 5 realistic cutting, tearing, rotation, blur, and fade */}
        <motion.div
          className="relative w-full will-change-transform"
          style={{
            transformOrigin: "20% 0%",
          }}
          initial={false}
          animate={
            reducedMotion
              ? { opacity: phase === "initial" ? 0 : 1, x: 0, y: 0, rotate: 0, filter: "blur(0px)" }
              : isCutting
              ? {
                  x: [0, 6, 18, 56],
                  y: [0, 14, 42, 138],
                  rotate: [0, -1.8, -5.2, -11.5],
                  scale: [1, 0.996, 0.985, 0.94],
                  opacity: [1, 0.98, 0.78, 0],
                  filter: ["blur(0px)", "blur(0.2px)", "blur(1.4px)", "blur(4.2px)"],
                }
              : {
                  x: 0,
                  y: 0,
                  rotate: 0,
                  scale: 1,
                  opacity: 1,
                  filter: "blur(0px)",
                }
          }
          transition={
            isCutting
              ? {
                  duration: 1.15,
                  times: [0, 0.16, 0.45, 1],
                  ease: [0.32, 0, 0.67, 0],
                }
              : { duration: 0.25 }
          }
        >
          {/* Inner paper sheet translating smoothly downward out of the slot */}
          <motion.div
            ref={contentRef}
            className="relative w-full will-change-transform"
            style={{
              y: reducedMotion ? 0 : isCutting ? 0 : paperTranslateY,
              opacity: reducedMotion ? 1 : isCutting ? 1 : paperOpacity,
              filter:
                "drop-shadow(0 18px 26px rgba(15, 23, 42, 0.10)) drop-shadow(0 5px 10px rgba(15, 23, 42, 0.06))",
            }}
          >
            {/* Subtle Serrated Top Tear Edge revealed the moment the cutter separates the paper */}
            {isCutting && !reducedMotion && (
              <svg
                viewBox="0 0 340 6"
                preserveAspectRatio="none"
                className="block w-full h-[6px] -mb-[1px]"
                aria-hidden="true"
              >
                <path d={TOP_ZIGZAG_PATH} fill="#FCFBF9" />
              </svg>
            )}

            {/* Thermal Paper Sheet Surface with Realistic Grain & Lighting */}
            <div
              className="relative w-full overflow-hidden"
              style={{
                background:
                  "linear-gradient(180deg, #F6F5F2 0%, #FDFCFA 5%, #FFFFFF 28%, #FDFCFA 82%, #F5F4F0 100%)",
                borderLeft: "1px solid rgba(15, 23, 42, 0.04)",
                borderRight: "1px solid rgba(15, 23, 42, 0.04)",
              }}
            >
              {/* Subtle Thermal Paper Micro-Grain Texture Overlay */}
              <div
                className="pointer-events-none absolute inset-0 opacity-[0.035] mix-blend-multiply"
                style={{
                  backgroundImage:
                    "radial-gradient(#1f2937 0.55px, transparent 0.55px), radial-gradient(#1f2937 0.45px, #ffffff 0.45px)",
                  backgroundSize: "14px 14px",
                  backgroundPosition: "0 0, 7px 7px",
                }}
              />

              {/* Subtle Vertical Paper Curvature Highlight */}
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "linear-gradient(90deg, rgba(0,0,0,0.025) 0%, rgba(255,255,255,0.22) 18%, transparent 50%, rgba(255,255,255,0.16) 84%, rgba(0,0,0,0.03) 100%)",
                }}
              />

              {/* Actual Dynamic Invoice Content */}
              <div className="relative z-10">
                <InvoiceContent data={data} />
              </div>

              {/* Subtle Bottom Curl Depth Shading right above the perforated teeth */}
              <div
                className="pointer-events-none absolute bottom-0 inset-x-0 h-5"
                style={{
                  background:
                    "linear-gradient(180deg, transparent 0%, rgba(15,23,42,0.03) 100%)",
                }}
              />
            </div>

            {/* Precision SVG Zigzag Perforated Bottom Edge */}
            <svg
              viewBox="0 0 340 7"
              preserveAspectRatio="none"
              className="block w-full h-[7px] -mt-[1px]"
              aria-hidden="true"
            >
              <path d={BOTTOM_ZIGZAG_PATH} fill="#F5F4F0" />
            </svg>
          </motion.div>
        </motion.div>

        {/* Realistic Cast Shadow from the Printer's Metallic Lip onto the Top of the Emerging Paper */}
        {!isCutting && (
          <div
            className="pointer-events-none absolute top-0 inset-x-0 h-6 z-20"
            style={{
              background:
                "linear-gradient(180deg, rgba(64, 40, 12, 0.20) 0%, rgba(64, 40, 12, 0.08) 38%, transparent 100%)",
            }}
          />
        )}

        {/* Thermal Print-Head Warm Ink Materialization Sheen right at slot exit during active printing */}
        {isPrinting && !reducedMotion && (
          <div
            className="pointer-events-none absolute top-0 inset-x-0 h-4 z-20"
            style={{
              background:
                "linear-gradient(180deg, rgba(255, 250, 240, 0.55) 0%, transparent 100%)",
            }}
          />
        )}
      </motion.div>
    </div>
  );
}
