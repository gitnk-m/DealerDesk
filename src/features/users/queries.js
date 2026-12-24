import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";

export const userKeys = { all: ["users"], list: () => ["users", "list"] };

/** The dealership's logins, in role order (Admin only). */
export const useLogins = () => useQuery({ queryKey: userKeys.list(), queryFn: () => data.users.list() });

function useUserMutation(mutationFn) {
  const qc = useQueryClient();
  return useMutation({ mutationFn, onSettled: () => qc.invalidateQueries({ queryKey: userKeys.all }) });
}

/** Admin adds the dealership's Sale, Service or Backoffice login. */
export const useCreateLogin = (role) => useUserMutation((values) => data.users.create({ ...values, role }));
export const useSetActive = () => useUserMutation(({ id, active }) => data.users.setActive(id, active));

/** Admin: another login's password. Master: a dealer admin's. Only the activity log changes. */
export function useResetPassword() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, password }) => data.users.resetPassword(userId, password),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["activity"] }),
  });
}
