import { cn } from "@/lib/utils";

const Card = ({ className, ...props }) => (
  <div className={cn("rounded-lg border bg-card text-card-foreground", className)} {...props} />
);
const CardHeader = ({ className, ...props }) => (
  <div className={cn("flex items-start justify-between gap-3 p-4 pb-0", className)} {...props} />
);
const CardTitle = ({ className, ...props }) => (
  <h3 className={cn("text-base font-semibold leading-6", className)} {...props} />
);
const CardDescription = ({ className, ...props }) => (
  <p className={cn("mt-0.5 text-[13px] text-muted-foreground", className)} {...props} />
);
const CardContent = ({ className, ...props }) => <div className={cn("p-4", className)} {...props} />;

export { Card, CardHeader, CardTitle, CardDescription, CardContent };
