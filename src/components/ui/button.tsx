import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-full text-sm font-semibold ring-offset-background transition-[transform,background,background-color,border-color,color,box-shadow,opacity] duration-[160ms] ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
  {
    variants: {
      variant: {
        default: "glass-btn-primary text-white",
        destructive: "glass-btn-destructive text-white",
        outline: "glass-btn-crystal text-slate-800",
        secondary: "glass-btn-secondary text-slate-800",
        ghost: "glass-btn-ghost text-slate-700",
        link: "text-primary underline-offset-4 [@media(hover:hover)_and_(pointer:fine)]:hover:underline",
      },
      size: {
        default: "min-h-[38px] h-9 px-4 py-2",
        sm: "min-h-[34px] h-8 px-3.5 text-xs",
        lg: "min-h-[42px] h-10 px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  holdToConfirm?: boolean
  holdDurationMs?: number
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      holdToConfirm = false,
      holdDurationMs = 2000,
      onClick,
      onPointerDown,
      onPointerUp,
      onPointerLeave,
      onPointerCancel,
      onKeyDown,
      onKeyUp,
      disabled,
      children,
      title,
      ...props
    },
    ref
  ) => {
    const [isHolding, setIsHolding] = React.useState(false)
    const timerRef = React.useRef<number | null>(null)
    const completedRef = React.useRef(false)

    const clearHold = React.useCallback(() => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      setIsHolding(false)
    }, [])

    React.useEffect(() => {
      return () => {
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current)
        }
      }
    }, [])

    const startHold = React.useCallback(
      (triggerEvent: React.SyntheticEvent<HTMLButtonElement>) => {
        if (disabled || !holdToConfirm) return
        clearHold()
        completedRef.current = false
        setIsHolding(true)
        timerRef.current = window.setTimeout(() => {
          completedRef.current = true
          setIsHolding(false)
          timerRef.current = null
          onClick?.(triggerEvent as unknown as React.MouseEvent<HTMLButtonElement>)
        }, holdDurationMs)
      },
      [disabled, holdToConfirm, clearHold, holdDurationMs, onClick]
    )

    if (asChild) {
      return (
        <Slot
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          onClick={onClick}
          {...props}
        >
          {children}
        </Slot>
      )
    }

    if (holdToConfirm) {
      return (
        <button
          className={cn(
            buttonVariants({ variant, size, className }),
            "hold-confirm-btn"
          )}
          ref={ref}
          disabled={disabled}
          data-holding={isHolding ? "true" : "false"}
          title={title || "Press and hold for 2 seconds to confirm"}
          onPointerDown={(e) => {
            onPointerDown?.(e)
            if (e.button === 0) {
              startHold(e)
            }
          }}
          onPointerUp={(e) => {
            onPointerUp?.(e)
            clearHold()
          }}
          onPointerLeave={(e) => {
            onPointerLeave?.(e)
            clearHold()
          }}
          onPointerCancel={(e) => {
            onPointerCancel?.(e)
            clearHold()
          }}
          onKeyDown={(e) => {
            onKeyDown?.(e)
            if ((e.key === " " || e.key === "Enter") && !e.repeat) {
              e.preventDefault()
              startHold(e)
            }
          }}
          onKeyUp={(e) => {
            onKeyUp?.(e)
            if (e.key === " " || e.key === "Enter") {
              clearHold()
            }
          }}
          onClick={(e) => {
            e.preventDefault()
            if (completedRef.current) {
              completedRef.current = false
            }
          }}
          {...props}
        >
          <span className="hold-confirm-overlay" aria-hidden="true" />
          <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
            {children}
            {!disabled && (
              <span className="text-[10px] font-medium opacity-80 ml-0.5">
                {isHolding ? "Holding..." : "(Hold 2s)"}
              </span>
            )}
          </span>
        </button>
      )
    }

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled}
        onClick={onClick}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerLeave}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        title={title}
        {...props}
      >
        {children}
      </button>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
