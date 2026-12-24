import { useAuth } from "@/app/auth";
import { roleCan } from "@/domain/access";

/**
 * What the signed-in login may do (src/domain/access.js).
 *   can(action)    its role covers this: show the screen or the information
 *   canDo(action)  and the subscription allows changes: enable the button
 */
export function useCan() {
  const { profile, access } = useAuth();
  const can = (action) => roleCan(profile?.role, action);
  return { can, canDo: (action) => access === "full" && can(action) };
}
