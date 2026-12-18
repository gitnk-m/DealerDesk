import { supabase } from "./client";
import { run } from "./run";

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
  async recordLogin() {
    await run(supabase.rpc("record_login"));
  },
};
