import { Truck } from "lucide-react";
import { PartnersPage } from "@/features/partners/PartnersPage";

export const VENDOR_CONFIG = {
  kind: "vendors",
  noun: "vendor",
  title: "Vendors",
  intro: "Who supplies your bikes and spare parts. Every delivery you receive is linked to its vendor.",
  about: "A sub-dealer or distributor you buy bikes or spare parts from. Any vendor can supply any brand.",
  emptyText: "Add the vendors you buy from. You'll pick one each time bikes or parts arrive.",
  namePlaceholder: "e.g. Sri Balaji Motors",
  hideNote: "It won't be offered when you receive bikes or parts. What you already received from it keeps its name. You can show it again later.",
  withGstin: true,
  withParts: true,
  icon: Truck,
};

export default function VendorsPage() {
  return <PartnersPage config={VENDOR_CONFIG} />;
}
