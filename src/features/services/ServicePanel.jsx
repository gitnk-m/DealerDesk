import * as React from "react";
import { useAuth } from "@/app/auth";
import { useLastDefined } from "@/lib/use-last-defined";
import { ServiceSheet } from "./ServiceSheet";
import { LogServiceCallDialog } from "./LogServiceCallDialog";

/** The service details panel and its Log call dialog. The panel steps aside while the dialog is open. */
export function ServicePanel({ serviceId, onClose, services }) {
  const { profile, access } = useAuth();
  const [logging, setLogging] = React.useState(false);
  const current = services.find((s) => s.id === serviceId);
  const shown = useLastDefined(current);
  const canWrite = access === "full" && (profile.role === "admin" || current?.ownerId === profile.id);

  return (
    <>
      <ServiceSheet
        open={Boolean(current) && !logging}
        onOpenChange={(o) => !o && onClose()}
        service={shown}
        canWrite={canWrite}
        showOwner={profile.role === "admin"}
        onLogCall={() => setLogging(true)}
      />
      <LogServiceCallDialog open={logging} onOpenChange={(o) => !o && setLogging(false)} service={shown} />
    </>
  );
}
