import { cn } from "@/lib/utils";

const Table = ({ className, ...props }) => (
  <div className="relative w-full overflow-x-auto">
    <table className={cn("w-full border-collapse text-sm", className)} {...props} />
  </div>
);
const TableHeader = (props) => <thead {...props} />;
const TableBody = (props) => <tbody {...props} />;
const TableRow = ({ className, ...props }) => (
  <tr className={cn("border-t transition-colors hover:bg-accent/60", className)} {...props} />
);
const TableHead = ({ className, ...props }) => (
  <th
    scope="col"
    className={cn(
      "bg-muted px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground whitespace-nowrap",
      className
    )}
    {...props}
  />
);
const TableCell = ({ className, ...props }) => <td className={cn("px-4 py-3 align-middle", className)} {...props} />;

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell };
