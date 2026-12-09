import { motion } from "motion/react";

export type PrinterPhase = "initial" | "printing" | "completed" | "cutting" | "ready";

interface ThermalPrinterHeadProps {
  phase: PrinterPhase;
  reducedMotion?: boolean;
}

export function ThermalPrinterHead({
  phase,
  reducedMotion = false,
}: ThermalPrinterHeadProps) {
  const isPrinting = phase === "printing";
  const isCutting = phase === "cutting";

  return (
    <motion.div
      className="relative w-full max-w-[392px] mx-auto select-none"
      animate={
        reducedMotion
          ? { x: 0, y: 0, rotate: 0 }
          : isPrinting
          ? {
              y: [0, -0.75, 0.45, -0.55, 0.5, -0.35, 0],
              x: [0, 0.35, -0.35, 0.25, -0.25, 0.15, 0],
              rotate: [0, 0.08, -0.08, 0.05, -0.05, 0],
            }
          : isCutting
          ? {
              y: [0, 2.2, -1.0, 0.4, 0],
              x: [0, -0.6, 0.6, 0],
              rotate: [0, -0.35, 0.2, 0],
            }
          : { x: 0, y: 0, rotate: 0 }
      }
      transition={
        isPrinting
          ? {
              duration: 0.22,
              repeat: Infinity,
              ease: "linear",
            }
          : isCutting
          ? {
              duration: 0.38,
              ease: [0.22, 1, 0.36, 1],
            }
          : {
              type: "spring",
              stiffness: 340,
              damping: 26,
            }
      }
    >
      {/* Ambient soft drop shadow beneath the metallic printer body */}
      <div
        className="pointer-events-none absolute -inset-x-2 top-3 bottom-[-10px] rounded-[22px] blur-xl opacity-55"
        style={{
          background:
            "radial-gradient(ellipse at 50% 45%, rgba(138, 94, 43, 0.32) 0%, rgba(186, 135, 72, 0.12) 55%, transparent 80%)",
        }}
      />

      {/* Main Champagne-Gold / Warm Bronze Horizontal Printer Chassis */}
      <div
        className="relative z-20 rounded-[14px] overflow-hidden"
        style={{
          background:
            "linear-gradient(180deg, #FCF8EE 0%, #EFE2C5 12%, #DFC08E 34%, #C19153 68%, #996A32 88%, #734C1F 100%)",
          boxShadow:
            "0 14px 28px -8px rgba(102, 66, 24, 0.36), 0 4px 10px -2px rgba(72, 46, 15, 0.2), inset 0 1.5px 1px rgba(255, 253, 245, 0.95), inset 0 -1px 2px rgba(68, 41, 13, 0.45)",
        }}
      >
        {/* Brushed Metallic Micro-Highlight & Dynamic Luster Sweep */}
        <div
          className="relative h-[38px] sm:h-[42px] w-full flex items-center justify-between px-4 overflow-hidden"
          style={{
            background:
              "linear-gradient(90deg, rgba(255,255,255,0.12) 0%, rgba(255,252,240,0.42) 22%, rgba(255,255,255,0.06) 52%, rgba(255,248,225,0.28) 82%, rgba(92,58,20,0.12) 100%)",
          }}
        >
          {/* Animated specular sheen sweep across champagne body during printing */}
          {!reducedMotion && isPrinting && (
            <motion.div
              className="pointer-events-none absolute inset-y-0 w-28"
              style={{
                background:
                  "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.42) 50%, transparent 100%)",
                transform: "skewX(-24deg)",
              }}
              initial={{ left: "-35%" }}
              animate={{ left: "125%" }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            />
          )}

          {/* Subtle engraved micro-seam highlight on upper chamfer */}
          <div
            className="pointer-events-none absolute top-[2px] inset-x-3 h-[2px] rounded-full opacity-80"
            style={{
              background:
                "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.92) 30%, rgba(255,255,255,0.95) 70%, transparent 100%)",
            }}
          />

          {/* Recessed micro indicator light on right edge */}
          <div className="ml-auto flex items-center gap-1.5 z-10">
            <span
              className="inline-block h-1.5 w-1.5 rounded-full transition-all duration-300"
              style={{
                backgroundColor:
                  phase === "printing"
                    ? "#FDE68A"
                    : phase === "completed" || phase === "ready"
                    ? "#6EE7B7"
                    : phase === "cutting"
                    ? "#FCA5A5"
                    : "rgba(255,255,255,0.45)",
                boxShadow:
                  phase === "printing"
                    ? "0 0 8px 1.5px rgba(253, 230, 138, 0.9)"
                    : phase === "completed" || phase === "ready"
                    ? "0 0 8px 1.5px rgba(110, 231, 183, 0.85)"
                    : phase === "cutting"
                    ? "0 0 10px 2px rgba(252, 165, 165, 0.95)"
                    : "inset 0 0 2px rgba(0,0,0,0.35)",
              }}
            />
          </div>
        </div>

        {/* Recessed Dark Horizontal Paper Exit Slot */}
        <div
          className="relative h-[6px] w-full flex items-center justify-center overflow-hidden"
          style={{
            background:
              "linear-gradient(180deg, #2B1A09 0%, #140B03 55%, #3B250F 100%)",
            boxShadow:
              "inset 0 2px 3px rgba(0,0,0,0.85), inset 0 -1px 1px rgba(255,220,165,0.22)",
          }}
        >
          {/* Inner paper guide rail shadow */}
          <div className="w-[86%] h-[2px] rounded-full bg-black/80" />

          {/* Scene 5: Animated Horizontal Metallic Cutter Blade Glint */}
          {!reducedMotion && isCutting && (
            <motion.div
              className="pointer-events-none absolute inset-y-0 w-24 z-30"
              style={{
                background:
                  "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.95) 45%, #FEF3C7 55%, transparent 100%)",
                boxShadow: "0 0 12px 2px rgba(255, 248, 220, 0.85)",
              }}
              initial={{ left: "-25%", opacity: 0.9 }}
              animate={{ left: "115%", opacity: [0.9, 1, 0] }}
              transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            />
          )}
        </div>

        {/* Lower Metallic Lip Beneath the Printing Slot */}
        <div
          className="relative h-[10px] sm:h-[11px] w-full"
          style={{
            background:
              "linear-gradient(180deg, #A2733A 0%, #D4B07A 45%, #E7CE9F 80%, #B8874B 100%)",
            boxShadow:
              "inset 0 1px 1px rgba(255, 249, 232, 0.65), inset 0 -1.5px 2px rgba(84, 53, 19, 0.45)",
          }}
        />
      </div>
    </motion.div>
  );
}
