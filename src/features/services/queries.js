import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";
import { todayISO } from "@/features/enquiries/queries";

export const serviceKeys = {
  list: () => ["services", "list"],
  followUps: (id) => ["services", "followUps", id],
  reminderDays: (dealerId) => ["services", "reminderDays", dealerId],
};

export const useServices = () => useQuery({ queryKey: serviceKeys.list(), queryFn: () => data.services.list() });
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
    },
  });
}

export const isOpen = (s) => !s.outcome;

/**
 * Where an open service stands for calling:
 * - "overdue": the planned call date has passed, or (no call planned) the service is overdue
 * - "due": call today, or (no call planned) the service is in its reminder window
 * - "upcoming": not yet due, or the next call is planned for a later day
 * Closed services (done, skipped, cancelled) return null.
 */
export function callState(s, today = todayISO()) {
  if (!isOpen(s)) return null;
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

export const vehicleLine = (s) => [s.modelName, s.variantName, s.colour].filter(Boolean).join(" · ");
export const serviceLine = (s) => `${s.name} · ${s.serviceType === "free" ? "Free" : "Paid"}`;
