import { Landmark } from "lucide-react";
import { PartnersPage } from "@/features/partners/PartnersPage";

export const FINANCIER_CONFIG = {
  kind: "financiers",
  noun: "financier",
  title: "Financiers",
  intro: "Banks and finance companies that fund your customers' bikes. Picked at retail when the customer takes finance.",
  about: "A bank or finance company that funds customers' bikes. No amounts are recorded.",
  emptyText: "Add the financiers your customers use. You'll pick one at retail when a bike is sold on finance.",
  namePlaceholder: "e.g. Shriram Finance",
  hideNote: "It won't be offered for new retails. Bikes already sold on its finance keep its name. You can show it again later.",
  withGstin: false,
  icon: Landmark,
};

export default function FinanciersPage() {
  return <PartnersPage config={FINANCIER_CONFIG} />;
}
