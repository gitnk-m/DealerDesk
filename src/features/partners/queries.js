import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

/** kind: "vendors" | "financiers" — the two lists work the same way. */
export const partnerKeys = { list: (kind) => [kind, "list"] };

export const usePartners = (kind) => useQuery({ queryKey: partnerKeys.list(kind), queryFn: () => data[kind].list() });

export function useSavePartner(kind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ action, dealerId, id, version, values }) => {
      if (action === "create") return data[kind].create(dealerId, values);
      if (action === "hide") return data[kind].hide(id, version);
      if (action === "restore") return data[kind].restore(id, version);
      return data[kind].update(id, version, values);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: [kind] }),
  });
}
