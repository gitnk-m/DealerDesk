import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

export const userKeys = {
  all: ["users"],
  list: () => ["users", "list"],
  customersOf: (ownerId) => ["users", "customers", ownerId],
};

export const useUsers = () => useQuery({ queryKey: userKeys.list(), queryFn: () => data.users.listWithCounts() });

export const useCustomersOf = (ownerId, enabled = true) =>
  useQuery({ queryKey: userKeys.customersOf(ownerId), queryFn: () => data.customers.listByOwner(ownerId), enabled: !!ownerId && enabled });

function useUserMutation(mutationFn) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSettled: () => {
      qc.invalidateQueries({ queryKey: userKeys.all });
      // moving customers changes who owns them and their enquiries
      qc.invalidateQueries({ queryKey: ["customers"] });
      qc.invalidateQueries({ queryKey: ["enquiries"] });
      for (const key of ["bookings", "retails", "services"]) qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Admin adds an executive to their own dealership. */
export const useCreateExecutive = () => useUserMutation((values) => data.users.create(values));
/** Admin: an executive's password. Master: a dealer admin's. Only the activity log changes. */
export function useResetPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, password }) => data.users.resetPassword(userId, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["activity"] }),
  });
}
export const useSetActive = () => useUserMutation(({ id, active }) => data.users.setActive(id, active));
export const useMoveCustomers = () =>
  useUserMutation(({ fromId, toId, customerId, reason }) =>
    customerId ? data.customers.move(customerId, toId, reason).then(() => 1) : data.customers.moveAll(fromId, toId, reason)
  );
