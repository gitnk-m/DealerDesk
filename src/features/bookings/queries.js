import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";
import { useCan } from "@/app/use-can";

export const bookingKeys = { list: () => ["bookings", "list"] };
/** Loads only for logins that may see it; stays empty for the others. */
export function useBookings() {
  const { can } = useCan();
  return useQuery({ queryKey: bookingKeys.list(), queryFn: () => data.bookings.list(), enabled: can("bookings_view") });
}

/** Any booking change: fn receives the data provider. Bookings, enquiries, stock and notifications refresh afterwards. */
export function useBookingChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data),
    onSettled: () => {
      for (const key of ["bookings", "enquiries", "customers", "vehicles", "notifications", "payments"]) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** In-stock vehicles of this variant and colour (colour compared without case), oldest first. */
export const matchingStock = (vehicles, variantId, colour) =>
  vehicles
    .filter((v) => v.status === "in_stock" && v.variantId === variantId && colour && v.colour.toLowerCase() === colour.trim().toLowerCase())
    .sort((a, b) => a.receivedOn.localeCompare(b.receivedOn));
