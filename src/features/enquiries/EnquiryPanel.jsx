import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/app/auth";
import { useLastDefined } from "@/lib/use-last-defined";
import { BookDialog } from "@/features/bookings/BookDialog";
import { EnquirySheet } from "./EnquirySheet";
import { LogFollowUpDialog } from "./LogFollowUpDialog";
import { EditEnquiryDialog } from "./EditEnquiryDialog";

/**
 * The enquiry details panel and its dialogs (log follow-up, edit, book), driven by an enquiry id.
 * The panel steps aside while a dialog is open and comes back after it closes.
 */
export function EnquiryPanel({ enquiryId, onClose, enquiries }) {
  const { profile, access } = useAuth();
  const navigate = useNavigate();
  const [action, setAction] = React.useState(null); // log | edit | book
  const current = enquiries.find((e) => e.id === enquiryId);
  const shown = useLastDefined(current);
  const canWrite = access === "full" && (profile.role === "admin" || current?.ownerId === profile.id);
  const closeAction = (o) => !o && setAction(null);

  return (
    <>
      <EnquirySheet
        open={Boolean(current) && !action}
        onOpenChange={(o) => !o && onClose()}
        enquiry={shown}
        canWrite={canWrite}
        showOwner={profile.role === "admin"}
        onLogFollowUp={() => setAction("log")}
        onEdit={() => setAction("edit")}
        onBook={() => setAction("book")}
      />
      <LogFollowUpDialog open={action === "log"} onOpenChange={closeAction} enquiry={shown} />
      <EditEnquiryDialog open={action === "edit"} onOpenChange={closeAction} enquiry={shown} />
      <BookDialog
        open={action === "book"}
        onOpenChange={closeAction}
        enquiry={shown}
        onBooked={(id) => {
          onClose();
          navigate(`/bookings?open=${id}`);
        }}
      />
    </>
  );
}
