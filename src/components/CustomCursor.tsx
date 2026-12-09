import { useEffect, useRef } from "react";

/**
 * Zero-lag, 100% GPU compositor-only custom black arrow cursor:
 * - Updates synchronously on pointermove via translate3d (0ms rAF lag, zero rAF loop).
 * - Automatically hidden on coarse/touch pointers.
 */
export function CustomCursor() {
  const cursorPointerRef = useRef<HTMLDivElement>(null);
  const cursorPointerInnerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) {
      return;
    }

    let isVisible = false;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;

      const pointerEl = cursorPointerRef.current;
      if (!pointerEl) return;

      pointerEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;

      if (!isVisible) {
        isVisible = true;
        pointerEl.style.opacity = "1";
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      if (cursorPointerInnerRef.current) {
        cursorPointerInnerRef.current.style.transform = "scale(0.88)";
      }
    };

    const onPointerUp = () => {
      if (cursorPointerInnerRef.current) {
        cursorPointerInnerRef.current.style.transform = "scale(1)";
      }
    };

    const onMouseLeave = () => {
      isVisible = false;
      if (cursorPointerRef.current) cursorPointerRef.current.style.opacity = "0";
    };

    const onMouseEnter = () => {
      isVisible = true;
      if (cursorPointerRef.current) cursorPointerRef.current.style.opacity = "1";
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    document.documentElement.addEventListener("mouseleave", onMouseLeave, { passive: true });
    document.documentElement.addEventListener("mouseenter", onMouseEnter, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      document.documentElement.removeEventListener("mouseleave", onMouseLeave);
      document.documentElement.removeEventListener("mouseenter", onMouseEnter);
    };
  }, []);

  return (
    <>
      <style>{`
        @media (hover: hover) and (pointer: fine) {
          body, a, button, input, select, textarea, [role="button"], .cursor-pointer, iframe, * {
            cursor: none !important;
          }
        }
      `}</style>

      {/* Zero-Latency Black Tailed-Arrow Pointer */}
      <div
        ref={cursorPointerRef}
        className="fixed top-0 left-0 pointer-events-none z-[99999] will-change-transform opacity-0"
        style={{
          marginLeft: "-5px",
          marginTop: "-2px",
        }}
      >
        <div
          ref={cursorPointerInnerRef}
          style={{
            transition: "transform 90ms ease-out",
            transformOrigin: "5px 2px",
          }}
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M4 2L4 17.6L7.9 14.3L10.6 20.4L13.4 19.1L10.7 13L16 12.6L4 2Z"
              fill="#000000"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinejoin="round"
              paintOrder="stroke fill"
            />
          </svg>
        </div>
      </div>
    </>
  );
}
