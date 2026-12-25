import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";
import { useAuth } from "@/app/auth";

const key = (...parts) => ["partBills", ...parts];

export const usePartBills = (range, enabled = true) => useQuery({ queryKey: key("list", range), queryFn: () => data.partBills.list(range), enabled });
export const usePartReturns = (range, enabled = true) => useQuery({ queryKey: key("returns", range), queryFn: () => data.partBills.returns(range), enabled });
export const usePartBill = (id) => useQuery({ queryKey: key("bill", id), queryFn: () => data.partBills.get(id), enabled: Boolean(id) });

/** The name for a full mobile number: null when it is new. */
export const usePartCustomerName = (mobile) =>
  useQuery({ queryKey: key("customer", mobile), queryFn: () => data.partBills.customerName(mobile), enabled: /^[6-9]\d{9}$/.test(mobile) });

/** true when this dealership types the numbers of its paper bills. */
export function useManualBillNumbers() {
  const { dealer } = useAuth();
  return useQuery({ queryKey: key("manualNumbers"), queryFn: () => data.partBills.manualNumbers(dealer.id), enabled: Boolean(dealer) });
}
export const useMissingBillNumbers = (enabled) =>
  useQuery({ queryKey: key("missingNumbers"), queryFn: () => data.partBills.missingNumbers(), enabled });

/** Any change to parts bills: fn receives data.partBills. Bills, stock, customers and the activity log refresh afterwards. */
export function usePartBillChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data.partBills),
    onSettled: () => Promise.all(["partBills", "parts", "customers", "activity"].map((k) => qc.invalidateQueries({ queryKey: [k] }))),
  });
}
