import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/app/auth";
import { useCan } from "@/app/use-can";
import { homePathFor } from "@/app/navigation";
import { AccountProblem, FullPageLoading } from "@/features/auth/AccountProblem";

/** Signed-in users with a working profile only. Others see why, or go to the login page. */
export function RequireAuth() {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === "loading") return <FullPageLoading />;
  if (auth.status === "signed_out" || auth.status === "unconfigured") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (auth.status !== "signed_in") return <AccountProblem kind={auth.status} />;
  if (auth.access === "blocked") return <AccountProblem kind="suspended" />;
  return <Outlet />;
}

/** Only the listed roles; anyone else is sent to their own home page. */
export function RequireRole({ roles }) {
  const { profile } = useAuth();
  if (!roles.includes(profile.role)) return <Navigate to={homePathFor(profile.role)} replace />;
  return <Outlet />;
}

/** Only roles that may do this (src/domain/access.js); anyone else is sent to their own home page. */
export function RequireCan({ action }) {
  const { profile } = useAuth();
  const { can } = useCan();
  if (!can(action)) return <Navigate to={homePathFor(profile.role)} replace />;
  return <Outlet />;
}

export function HomeRedirect() {
  const { profile } = useAuth();
  return <Navigate to={homePathFor(profile.role)} replace />;
}
