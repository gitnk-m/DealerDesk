import * as React from "react";
import { useCan } from "@/app/use-can";
import { useLastDefined } from "@/lib/use-last-defined";
import { ServiceSheet } from "./ServiceSheet";
import { LogServiceCallDialog } from "./LogServiceCallDialog";

/** The service details panel and its Log call dialog. The panel steps aside while the dialog is open. */
export function ServicePanel({ serviceId, onClose, services }) {
  const { can, canDo } = useCan();
  const [logging, setLogging] = React.useState(false);
  const current = services.find((s) => s.id === serviceId);
  const shown = useLastDefined(current);

  return (
    <>
      <ServiceSheet
        open={Boolean(current) && !logging}
        onOpenChange={(o) => !o && onClose()}
        service={shown}
        canWrite={canDo("service_calls")}
        canCheckIn={canDo("workshop")}
        canSeeJob={can("workshop_view")}
        canOpenSale={can("bookings_view")}
        onLogCall={() => setLogging(true)}
      />
      <LogServiceCallDialog open={logging} onOpenChange={(o) => !o && setLogging(false)} service={shown} />
    </>
  );
}
