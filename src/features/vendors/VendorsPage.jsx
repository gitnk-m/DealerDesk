import { Truck } from "lucide-react";
import { PartnersPage } from "@/features/partners/PartnersPage";

export const VENDOR_CONFIG = {
  kind: "vendors",
  noun: "vendor",
  title: "Vendors",
  intro: "Who supplies your bikes. Every vehicle you receive is linked to its vendor.",
  about: "A sub-dealer or distributor you buy bikes from. Any vendor can supply any brand.",
  emptyText: "Add the vendors you buy bikes from. You'll pick one each time a vehicle arrives.",
  namePlaceholder: "e.g. Sri Balaji Motors",
  hideNote: "It won't be offered when you receive new vehicles. Vehicles already received from it keep its name. You can show it again later.",
  withGstin: true,
  icon: Truck,
};

export default function VendorsPage() {
  return <PartnersPage config={VENDOR_CONFIG} />;
}
