import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/components/ui/card";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { StatCard } from "@/components/StatCard";

// Sample rows — replace with Firestore data (see src/lib/firebase.js)
const STOCK = [
  { id: 1, model: "[Model A]", colour: "[Colour]", chassis: "[Chassis no.]", status: "In stock" },
  { id: 2, model: "[Model B]", colour: "[Colour]", chassis: "[Chassis no.]", status: "Booked" },
  { id: 3, model: "[Model C]", colour: "[Colour]", chassis: "[Chassis no.]", status: "In transit" },
];

const STATUS_VARIANT = { "In stock": "success", Booked: "warning", "In transit": "info", Delivered: "success" };

export default function VehicleStock() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] leading-[34px] font-bold">Vehicle stock</h1>
          <p className="mt-1 text-sm text-muted-foreground">Every vehicle in the showroom and godown, with its status.</p>
        </div>
        <div className="flex gap-2.5">
          <Button variant="outline">Export</Button>
          <Button><Plus aria-hidden="true" />Add vehicle</Button>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        <StatCard label="Vehicles in stock" value="[—]" delta="[vs last month]" />
        <StatCard label="Bookings this month" value="[—]" delta="[vs last month]" />
        <StatCard label="Pending deliveries" value="[—]" delta="[overdue]" />
        <StatCard label="Stock value" value="₹ [—]" delta="[vs last month]" />
      </div>

      <div className="flex flex-wrap items-start gap-4">
        <Card className="min-w-0 flex-[999_1_560px] overflow-hidden">
          <CardHeader className="pb-4"><CardTitle>Stock list</CardTitle></CardHeader>
          <Table>
            <TableHeader>
              <tr>
                <TableHead>Model</TableHead>
                <TableHead>Colour</TableHead>
                <TableHead>Chassis no.</TableHead>
                <TableHead>Status</TableHead>
                <TableHead><span className="sr-only">Actions</span></TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {STOCK.map((v) => (
                <TableRow key={v.id}>
                  <TableCell className="font-semibold">{v.model}</TableCell>
                  <TableCell className="text-muted-foreground">{v.colour}</TableCell>
                  <TableCell className="font-mono text-[13px] text-muted-foreground">{v.chassis}</TableCell>
                  <TableCell><Badge variant={STATUS_VARIANT[v.status]} dot>{v.status}</Badge></TableCell>
                  <TableCell className="text-right"><Button variant="outline" size="sm">View</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <Card className="flex-[1_1_300px]">
          <CardHeader>
            <div>
              <CardTitle>Today's deliveries</CardTitle>
              <CardDescription>[Date]</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <p className="text-sm text-muted-foreground">No deliveries loaded yet.</p>
            <Button variant="outline" className="mt-4 w-full">View all deliveries</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
