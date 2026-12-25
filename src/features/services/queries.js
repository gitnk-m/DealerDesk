import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { data } from "@/data";
import { ROLE_LABELS } from "@/domain/constants";
import { useCan } from "@/app/use-can";
import { todayISO } from "@/features/enquiries/queries";

export const serviceKeys = {
  list: () => ["services", "list"],
  followUps: (id) => ["services", "followUps", id],
  reminderDays: (dealerId) => ["services", "reminderDays", dealerId],
};

/** Loads only for logins that may see it; stays empty for the others. */
export function useServices() {
  const { can } = useCan();
  return useQuery({ queryKey: serviceKeys.list(), queryFn: () => data.services.list(), enabled: can("service_calls") });
}
export const useServiceFollowUps = (id) =>
  useQuery({ queryKey: serviceKeys.followUps(id), queryFn: () => data.services.followUps(id), enabled: Boolean(id) });
export const useReminderDays = (dealerId) =>
  useQuery({ queryKey: serviceKeys.reminderDays(dealerId), queryFn: () => data.services.reminderDays(dealerId), enabled: Boolean(dealerId) });

/** Any service change: fn receives the data provider. Services and sales refresh afterwards. */
export function useServiceChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["services"] });
      qc.invalidateQueries({ queryKey: ["retails"] });
      qc.invalidateQueries({ queryKey: ["jobCards"] });
    },
  });
}

export const isOpen = (s) => !s.outcome;
/** The bike came in for it: its job card closes it. */
export const inWorkshop = (s) => s.status === "in_workshop";

/**
 * Where an open service stands for calling:
 * - "overdue": the planned call date has passed, or (no call planned) the service is overdue
 * - "due": call today, or (no call planned) the service is in its reminder window
 * - "upcoming": not yet due, or the next call is planned for a later day
 * Closed services (done, skipped, cancelled) and those whose bike is in the workshop return null.
 */
export function callState(s, today = todayISO()) {
  if (!isOpen(s) || inWorkshop(s)) return null;
  if (s.nextFollowUpOn) {
    if (s.nextFollowUpOn < today) return "overdue";
    if (s.nextFollowUpOn === today) return "due";
    return "upcoming";
  }
  if (s.status === "overdue") return "overdue";
  if (s.status === "due") return "due";
  return "upcoming";
}

/** The date that orders the lists: the planned call, else the due date. */
export const callDate = (s) => s.nextFollowUpOn ?? s.dueOn;

export const SKIP_REASONS = ["Not reachable", "Serviced elsewhere", "Vehicle sold / moved away", "Not interested", "Other"];

/** "Last call 24/12/2026 by Service": Service and Backoffice share the list. */
export const lastCall = (s, lead = "Last call ") => `${lead}${format(new Date(s.lastCallAt), "dd/MM/yyyy")} by ${ROLE_LABELS[s.lastCallRole] ?? "DealerDesk"}`;

export const vehicleLine = (s) => [s.modelName, s.variantName, s.colour].filter(Boolean).join(" · ");
export const serviceLine = (s) => `${s.name} · ${s.serviceType === "free" ? "Free" : "Paid"}`;
