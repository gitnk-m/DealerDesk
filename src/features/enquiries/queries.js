import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { addDays } from "date-fns";
import { data } from "@/data";
import { useCan } from "@/app/use-can";
import { toISODate } from "@/lib/dates";
import { useCatalogue } from "@/features/catalogue/queries";

export const enquiryKeys = {
  list: () => ["enquiries", "list"],
  followUps: (id) => ["enquiries", "followUps", id],
};
export const customerKeys = { list: () => ["customers", "list"] };

/** Loads only for logins that may see it; stays empty for the others. */
export function useEnquiries() {
  const { can } = useCan();
  return useQuery({ queryKey: enquiryKeys.list(), queryFn: () => data.enquiries.list(), enabled: can("enquiries") });
}
/** Loads only for logins that may see it; stays empty for the others. */
export function useCustomers() {
  const { can } = useCan();
  return useQuery({ queryKey: customerKeys.list(), queryFn: () => data.customers.list(), enabled: can("enquiries") });
}
export const useFollowUps = (id) =>
  useQuery({ queryKey: enquiryKeys.followUps(id), queryFn: () => data.enquiries.followUps(id), enabled: Boolean(id) });

/** Any customer or enquiry change: fn receives the data provider. Refreshes enquiries and customers afterwards. */
export function useSalesChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["enquiries"] });
      qc.invalidateQueries({ queryKey: ["customers"] });
    },
  });
}

/** "YYYY-MM-DD" for today and n days from today (the user's calendar day). */
export const todayISO = () => toISODate(new Date());
export const inDaysISO = (n) => toISODate(addDays(new Date(), n));

/** Where an open enquiry's next follow-up stands: overdue, today or upcoming. */
export function dueState(enquiry, today = todayISO()) {
  if (enquiry.status !== "open" || !enquiry.nextFollowUpOn) return null;
  if (enquiry.nextFollowUpOn < today) return "overdue";
  if (enquiry.nextFollowUpOn === today) return "today";
  return "upcoming";
}

/** Models as picker options ("Honda Activa 6G"), each with its variants. */
export function useModelOptions() {
  const { data: tree = [], isLoading } = useCatalogue();
  const options = React.useMemo(
    () =>
      tree.flatMap((mk) =>
        mk.models.map((mo) => ({ value: mo.id, label: `${mk.name} ${mo.name}`, variants: mo.variants.map((v) => ({ value: v.id, label: v.name })) }))
      ),
    [tree]
  );
  return { options, isLoading };
}

export const LOST_REASONS = ["Bought elsewhere", "Price", "Postponed", "Not interested", "Other"];
