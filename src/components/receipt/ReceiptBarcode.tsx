import { useMemo } from "react";
import { generateBarcodePattern } from "./types";

interface ReceiptBarcodeProps {
  value: string;
  className?: string;
}

export function ReceiptBarcode({ value, className = "" }: ReceiptBarcodeProps) {
  const { bars, totalWidth } = useMemo(() => {
    const pattern = generateBarcodePattern(value);
    const rects: { x: number; width: number }[] = [];
    let cursor = 0;

    pattern.forEach((w, index) => {
      if (index % 2 === 0) {
        rects.push({ x: cursor, width: w });
      }
      cursor += w;
    });

    return { bars: rects, totalWidth: cursor };
  }, [value]);

  return (
    <div className={`flex flex-col items-center select-none ${className}`}>
      <svg
        viewBox={`0 0 ${totalWidth} 36`}
        className="w-full max-w-[228px] h-10 text-neutral-800"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Barcode for transaction ${value}`}
      >
        {bars.map((bar, idx) => (
          <rect
            key={idx}
            x={bar.x}
            y={0}
            width={bar.width}
            height={36}
            fill="currentColor"
            rx={0.12}
          />
        ))}
      </svg>
      <span className="mt-1.5 font-mono text-[10.5px] tracking-[0.14em] text-neutral-400 uppercase tabular-nums">
        {value}
      </span>
    </div>
  );
}
