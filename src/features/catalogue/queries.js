import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

export const catalogueKeys = { tree: () => ["catalogue", "tree"] };

export const useCatalogue = () => useQuery({ queryKey: catalogueKeys.tree(), queryFn: () => data.catalogue.tree() });

/** Any catalogue change: fn receives data.catalogue and returns its promise. Refreshes the tree afterwards. */
export function useCatalogueChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fn) => fn(data.catalogue),
    onSettled: () => qc.invalidateQueries({ queryKey: ["catalogue"] }),
  });
}
