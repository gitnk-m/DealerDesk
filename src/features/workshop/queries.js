import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

const key = (...parts) => ["jobCards", ...parts];

export const useActiveJobCards = (enabled = true) => useQuery({ queryKey: key("active"), queryFn: () => data.jobCards.active(), enabled });
export const useClosedJobCards = (q, enabled = true) => useQuery({ queryKey: key("closed", q), queryFn: () => data.jobCards.closed(q), enabled });
export const useJobCard = (id) => useQuery({ queryKey: key("card", id), queryFn: () => data.jobCards.get(id), enabled: Boolean(id) });
export const useBikeVisits = (card) => useQuery({ queryKey: key("visits", card.id), queryFn: () => data.jobCards.visits(card) });
export const useFindBikes = (text, enabled) => useQuery({ queryKey: key("find", text), queryFn: () => data.jobCards.findBikes(text), enabled, gcTime: 0 });

/** The open scheduled services of a bike sold here. */
export const useOpenServices = (vehicleId) =>
  useQuery({ queryKey: ["services", "openForBike", vehicleId], queryFn: () => data.services.openForBike(vehicleId), enabled: Boolean(vehicleId) });

/** Any change to a job card: fn receives data.jobCards. Job cards, stock, bill numbers, customers, services and the activity log refresh afterwards. */
export function useJobCardChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data.jobCards),
    onSettled: () => Promise.all(["jobCards", "parts", "partBills", "customers", "activity", "services", "retails"].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
}
