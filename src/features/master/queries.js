// Server data for the Master screens (TanStack Query). Screens use these hooks, never the data layer directly.
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

export const dealerKeys = {
  all: ["dealers"],
  list: () => ["dealers", "list"],
  detail: (id) => ["dealers", "detail", id],
  users: (id) => ["dealers", "users", id],
};

export const useDealers = (options = {}) => useQuery({ queryKey: dealerKeys.list(), queryFn: () => data.dealers.list(), ...options });

export const useDealer = (id) => useQuery({ queryKey: dealerKeys.detail(id), queryFn: () => data.dealers.get(id), enabled: !!id });

export const useDealerUsers = (id) =>
  useQuery({ queryKey: dealerKeys.users(id), queryFn: () => data.users.listForDealer(id), enabled: !!id });

/** Create (no id) or update (id + version) a dealer. */
export function useSaveDealer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, version, values }) => (id ? data.dealers.update(id, version, values) : data.dealers.create(values)),
    onSettled: () => qc.invalidateQueries({ queryKey: dealerKeys.all }),
  });
}

export function useCreateAdmin(dealerId) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (values) => data.users.create({ ...values, dealerId }),
    onSuccess: () => qc.invalidateQueries({ queryKey: dealerKeys.all }),
  });
}
