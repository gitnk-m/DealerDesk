import { supabase } from "./client";
import { run } from "./run";
import { DataError, toDataError } from "@/data/errors";

const toSession = (s) => (s ? { user: { id: s.user.id, email: s.user.email } } : null);

export const auth = {
  async signIn({ email, password }) {
    const data = await run(supabase.auth.signInWithPassword({ email: email.trim(), password }));
    return toSession(data.session);
  },
  async signOut() {
    await run(supabase.auth.signOut());
  },
  async getSession() {
    const data = await run(supabase.auth.getSession());
    return toSession(data.session);
  },
  onAuthChange(callback) {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(toSession(session)));
    return () => data.subscription.unsubscribe();
  },
  /** Checks the current password first, so a borrowed open session can't change it. */
  async changePassword({ currentPassword, newPassword }) {
    const { data: userData } = await supabase.auth.getUser();
    const email = userData?.user?.email;
    if (!email) throw new DataError("Your session has expired. Please sign in again.");
    const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
    if (check.error) {
      throw /invalid login credentials/i.test(check.error.message)
        ? new DataError("Your current password is wrong.", { code: "wrong_password" })
        : toDataError(check.error);
    }
    await run(supabase.auth.updateUser({ password: newPassword }));
  },
  async recordLogin() {
    await run(supabase.rpc("record_login"));
  },
};
