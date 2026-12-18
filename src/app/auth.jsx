import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { data } from "@/data";
import { accessFor } from "@/domain/subscription";

const AuthContext = React.createContext(null);

/**
 * status: "unconfigured" | "loading" | "signed_out" | "signed_in" | "no_profile" | "disabled" | "error"
 * access: "full" | "read_only" | "blocked" (dealer subscription; always "full" for Master)
 */
export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [session, setSession] = React.useState(data.configured ? undefined : null);

  React.useEffect(() => {
    if (!data.configured) return undefined;
    let alive = true;
    data.auth.getSession().then((s) => alive && setSession(s)).catch(() => alive && setSession(null));
    const unsubscribe = data.auth.onAuthChange((s) => setSession(s));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const userId = session?.user?.id;
  const me = useQuery({
    queryKey: ["me", userId],
    queryFn: () => data.me.get(userId),
    enabled: Boolean(userId),
    staleTime: 5 * 60 * 1000,
  });

  const signIn = React.useCallback(async (credentials) => {
    const s = await data.auth.signIn(credentials);
    data.auth.recordLogin().catch(() => {}); // a disabled login is refused here; the profile check shows why
    return s;
  }, []);

  const signOut = React.useCallback(async () => {
    try {
      await data.auth.signOut();
    } finally {
      setSession(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const profile = me.data?.profile ?? null;
  let status;
  if (!data.configured) status = "unconfigured";
  else if (session === undefined) status = "loading";
  else if (!session) status = "signed_out";
  else if (me.isPending) status = "loading";
  else if (me.isError) status = "error";
  else if (!profile) status = "no_profile";
  else if (!profile.active) status = "disabled";
  else status = "signed_in";

  const subscription = me.data?.subscription ?? null;
  const value = {
    status,
    session,
    profile,
    dealer: me.data?.dealer ?? null,
    subscription,
    access: profile?.role === "master" ? "full" : accessFor(subscription),
    error: me.error,
    signIn,
    signOut,
    refresh: me.refetch,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
