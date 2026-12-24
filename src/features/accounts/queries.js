import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";
import { useCan } from "@/app/use-can";

export const paymentKeys = {
  booking: (id) => ["payments", "booking", id],
  balance: (id) => ["payments", "balance", id],
  open: () => ["payments", "open"],
  list: (q) => ["payments", "list", q],
};

/** Receipts, refunds and kept amounts of one booking and its sale. */
export const usePayments = (bookingId) =>
  useQuery({ queryKey: paymentKeys.booking(bookingId), queryFn: () => data.payments.forBooking(bookingId), enabled: Boolean(bookingId) });
export const useBalance = (bookingId) =>
  useQuery({ queryKey: paymentKeys.balance(bookingId), queryFn: () => data.payments.balance(bookingId), enabled: Boolean(bookingId) });

/** Bookings and sales with something due or to be paid back. Loads only for Backoffice and Admin. */
export function useOpenBalances() {
  const { can } = useCan();
  return useQuery({ queryKey: paymentKeys.open(), queryFn: () => data.payments.open(), enabled: can("accounts") });
}
export const usePaymentList = (range) => useQuery({ queryKey: paymentKeys.list(range), queryFn: () => data.payments.list(range) });

/** Any money change: fn receives the data provider. Balances, sales and the activity log refresh afterwards. */
export function useMoneyChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data),
    onSettled: () => {
      for (const key of ["payments", "retails", "activity"]) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}
