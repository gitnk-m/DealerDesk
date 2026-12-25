import { useAuth } from "@/app/auth";
import { isWorkshopAction, roleCan } from "@/domain/access";

/**
 * What the signed-in login may do (src/domain/access.js).
 *   can(action)    its role covers this, and the dealer has it switched on: show the screen or the information
 *   canDo(action)  and the subscription allows changes: enable the button
 */
export function useCan() {
  const { profile, dealer, access } = useAuth();
  const can = (action) => roleCan(profile?.role, action) && (dealer?.workshopParts !== false || !isWorkshopAction(action));
  return { can, canDo: (action) => access === "full" && can(action) };
}
