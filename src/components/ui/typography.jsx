import { cva } from "class-variance-authority";
import { cn } from "@/lib/utils";

/* Type scale from the DealerDesk brand guidelines:
   H1 Space Grotesk Bold 30 px · H2 Space Grotesk Bold 22 px · H3 Inter Semibold 16 px
   Body Inter 14–15 px · Small / labels Inter Medium 12–13 px */
const headingStyles = {
  1: "font-display text-[30px] leading-9 font-bold tracking-tight",
  2: "font-display text-[22px] leading-7 font-bold tracking-tight",
  3: "font-sans text-base leading-6 font-semibold",
};

function Heading({ level = 1, as, className, ...props }) {
  const Comp = as || `h${level}`;
  return <Comp className={cn("text-foreground", headingStyles[level], className)} {...props} />;
}

const textVariants = cva("", {
  variants: {
    variant: {
      body: "text-sm leading-5",
      lead: "text-[15px] leading-6",
      small: "text-[13px] leading-[18px]",
      label: "text-[13px] leading-[18px] font-medium",
      caption: "text-xs font-semibold uppercase tracking-wide",
    },
    tone: {
      default: "text-foreground",
      muted: "text-muted-foreground",
      danger: "text-destructive",
      success: "text-success-foreground",
      accent: "text-brand-orange-deep",
    },
  },
  defaultVariants: { variant: "body", tone: "default" },
});

function Text({ as: Comp = "p", variant, tone, className, ...props }) {
  return <Comp className={cn(textVariants({ variant, tone }), className)} {...props} />;
}

/** Chassis, engine and invoice numbers: monospace so characters line up and 0/O differ. */
function Mono({ className, ...props }) {
  return <span className={cn("font-mono text-[13px] tracking-wide", className)} {...props} />;
}

export { Heading, Text, Mono, textVariants };
