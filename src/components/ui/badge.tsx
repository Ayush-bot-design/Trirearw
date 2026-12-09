import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "../../lib/utils"

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold shadow-[0_2px_6px_-2px_rgba(15,23,42,0.08),inset_0_1px_0_rgba(255,255,255,0.75)] transition-[transform,background-color,border-color,color] duration-150 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-[#234B8C]/30 bg-[#234B8C]/12 text-[#1d3e75]",
        secondary:
          "border-white/80 bg-white/48 text-slate-700",
        destructive:
          "border-rose-300/65 bg-rose-500/12 text-rose-700",
        outline:
          "border-white/88 bg-white/54 text-slate-700",
        success:
          "border-emerald-300/65 bg-emerald-500/12 text-emerald-700",
        warning:
          "border-amber-300/65 bg-amber-500/14 text-amber-800",
        info:
          "border-sky-300/65 bg-sky-500/12 text-sky-700",
        danger:
          "border-rose-300/65 bg-rose-500/12 text-rose-700",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export type BadgeProps = React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof badgeVariants>

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
