import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

export const bookingKeys = { list: () => ["bookings", "list"] };
export const useBookings = () => useQuery({ queryKey: bookingKeys.list(), queryFn: () => data.bookings.list() });

/** Any booking change: fn receives the data provider. Bookings, enquiries, stock and notifications refresh afterwards. */
export function useBookingChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data),
    onSettled: () => {
      for (const key of ["bookings", "enquiries", "customers", "vehicles", "notifications"]) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** In-stock vehicles of this variant and colour (colour compared without case), oldest first. */
export const matchingStock = (vehicles, variantId, colour) =>
  vehicles
    .filter((v) => v.status === "in_stock" && v.variantId === variantId && colour && v.colour.toLowerCase() === colour.trim().toLowerCase())
    .sort((a, b) => a.receivedOn.localeCompare(b.receivedOn));
