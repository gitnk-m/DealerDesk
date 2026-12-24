import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";
import { useCan } from "@/app/use-can";

export const retailKeys = { list: () => ["retails", "list"], services: (id) => ["retails", "services", id] };
/** Loads only for logins that may see it; stays empty for the others. */
export function useRetails() {
  const { can } = useCan();
  return useQuery({ queryKey: retailKeys.list(), queryFn: () => data.retails.list(), enabled: can("bookings_view") });
}
export const useRetailServices = (id) =>
  useQuery({ queryKey: retailKeys.services(id), queryFn: () => data.retails.services(id), enabled: Boolean(id) });

/** Any sale change: fn receives the data provider. Sales, bookings, stock and customers refresh afterwards. */
export function useRetailChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data),
    onSettled: () => {
      for (const key of ["retails", "bookings", "vehicles", "customers", "enquiries", "notifications", "payments", "services"]) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Registration numbers as stored: capitals, no spaces or hyphens. */
export const cleanReg = (text) => text.toUpperCase().replace(/[\s-]/g, "");
export const REGISTRATION = /^[A-Z0-9]{6,12}$/;
