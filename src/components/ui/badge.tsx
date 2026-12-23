import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-blue-50 text-[#1d63ed] border border-blue-200/60",
        navy: "bg-[#0b1f3a] text-white",
        success: "bg-emerald-50 text-emerald-700 border border-emerald-200/70",
        warning: "bg-amber-50 text-amber-700 border border-amber-200/70",
        danger: "bg-rose-50 text-rose-700 border border-rose-200/70",
        neutral: "bg-slate-100 text-slate-700 border border-slate-200/70",
        purple: "bg-violet-50 text-violet-700 border border-violet-200/70",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
