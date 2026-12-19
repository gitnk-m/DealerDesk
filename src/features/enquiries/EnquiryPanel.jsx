import * as React from "react";
import { useAuth } from "@/app/auth";
import { useLastDefined } from "@/lib/use-last-defined";
import { EnquirySheet } from "./EnquirySheet";
import { LogFollowUpDialog } from "./LogFollowUpDialog";

/**
 * The enquiry details panel and its follow-up dialog, driven by an enquiry id.
 * The panel steps aside while the dialog is open and comes back after it closes.
 */
export function EnquiryPanel({ enquiryId, onClose, enquiries }) {
  const { profile, access } = useAuth();
  const [logging, setLogging] = React.useState(false);
  const current = enquiries.find((e) => e.id === enquiryId);
  const shown = useLastDefined(current);
  const canWrite = access === "full" && (profile.role === "admin" || current?.ownerId === profile.id);

  return (
    <>
      <EnquirySheet
        open={Boolean(current) && !logging}
        onOpenChange={(o) => !o && onClose()}
        enquiry={shown}
        canWrite={canWrite}
        showOwner={profile.role === "admin"}
        onLogFollowUp={() => setLogging(true)}
      />
      <LogFollowUpDialog open={logging} onOpenChange={setLogging} enquiry={shown} />
    </>
  );
}
