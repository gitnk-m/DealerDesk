import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

export const partKeys = {
  list: () => ["parts", "list"],
  history: (id) => ["parts", "history", id],
  receipts: (q) => ["parts", "receipts", q],
  receipt: (id) => ["parts", "receipt", id],
  lastVendors: () => ["parts", "lastVendors"],
};

export const useParts = (enabled = true) => useQuery({ queryKey: partKeys.list(), queryFn: () => data.parts.list(), enabled });
export const usePartHistory = (id) => useQuery({ queryKey: partKeys.history(id), queryFn: () => data.parts.history(id), enabled: Boolean(id) });
export const usePartReceipts = (range) => useQuery({ queryKey: partKeys.receipts(range), queryFn: () => data.parts.receipts(range) });
export const usePartReceipt = (id) => useQuery({ queryKey: partKeys.receipt(id), queryFn: () => data.parts.receipt(id), enabled: Boolean(id) });
export const useLastVendors = (enabled) => useQuery({ queryKey: partKeys.lastVendors(), queryFn: () => data.parts.lastVendors(), enabled });

/** Any parts change: fn receives data.parts. Stock, receipts, vendors and the activity log refresh afterwards. */
export function usePartChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data.parts),
    onSettled: () => Promise.all(["parts", "vendors", "activity"].map((key) => qc.invalidateQueries({ queryKey: [key] }))),
  });
}
