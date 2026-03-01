import { create } from 'zustand';
import { supabase } from '../services/supabase/client';

async function checkIsAdmin(userId) {
  if (!userId) return false;
  try {
    const { data, error } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) return false;
    return !!data;
  } catch {
    return false;
  }
}

export const useAuthStore = create((set, get) => ({
  session: null,
  user: null,
  isAdmin: false,
  isAdminLoading: true,
  plan: 'free',
  isPlanLoading: true,
  isAuthLoading: true,
  authError: null,

  initAuth: async () => {
    set({ isAuthLoading: true, isAdminLoading: true, isPlanLoading: true, authError: null });
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      const session = data?.session || null;
      const user = session?.user || null;
      const isAdmin = user ? await checkIsAdmin(user.id) : false;
      let plan = 'free';
      if (user) {
        const { data: subRow } = await supabase
          .from('user_subscriptions')
          .select('plan,status')
          .eq('user_id', user.id)
          .maybeSingle();
        if (subRow?.status === 'active' && subRow?.plan) plan = subRow.plan;
      }
      set({ session, user, isAdmin, isAdminLoading: false, plan, isPlanLoading: false, isAuthLoading: false });
    } catch (e) {
      set({
        session: null,
        user: null,
        isAdmin: false,
        isAdminLoading: false,
        plan: 'free',
        isPlanLoading: false,
        isAuthLoading: false,
        authError: e?.message || String(e),
      });
    }
  },

  // Important: set session immediately so route guards don't "bounce"
  // while we asynchronously determine admin status.
  setSession: (session) => {
    const nextSession = session || null;
    const user = nextSession?.user || null;

    // Preserve existing admin state for the same user while we re-check.
    // This prevents AdminRoute from unmounting/remounting the admin page.
    const prev = get();
    const sameUser = !!user && prev.user?.id === user.id;
    const preservedIsAdmin = sameUser ? prev.isAdmin : false;
    const preservedPlan = sameUser ? prev.plan : 'free';

    // Update auth state immediately (no awaits).
    set({
      session: nextSession,
      user,
      isAdmin: preservedIsAdmin,
      isAdminLoading: !!user,
      plan: preservedPlan,
      isPlanLoading: !!user,
    });

    // Resolve admin status in the background.
    if (!user) {
      set({ isAdmin: false, isAdminLoading: false, plan: 'free', isPlanLoading: false });
      return;
    }

    checkIsAdmin(user.id)
      .then((isAdmin) => set({ isAdmin, isAdminLoading: false }))
      .catch(() => set({ isAdmin: false, isAdminLoading: false }));

    supabase
      .from('user_subscriptions')
      .select('plan,status')
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        const nextPlan = data?.status === 'active' && data?.plan ? data.plan : 'free';
        set({ plan: nextPlan, isPlanLoading: false });
      })
      .catch(() => set({ plan: 'free', isPlanLoading: false }));
  },

  signUp: async ({ email, password, phone }) => {
    set({ authError: null });
    const { error } = await supabase.auth.signUp({ 
      email, 
      password,
      options: {
        data: {
          phone: phone || '',
        }
      }
    });
    if (error) {
      set({ authError: error.message });
      throw error;
    }
  },

  signIn: async ({ email, password }) => {
    set({ authError: null });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      set({ authError: error.message });
      throw error;
    }

    // Proactively hydrate the store (don't wait for onAuthStateChange).
    // This prevents "first login doesn't redirect" behavior.
    get().setSession(data?.session || null);
  },

  signOut: async () => {
    set({ authError: null });
    const { error } = await supabase.auth.signOut();
    if (error) {
      set({ authError: error.message });
      throw error;
    }
    set({ session: null, user: null, isAdmin: false, isAdminLoading: false, plan: 'free', isPlanLoading: false });
  },

  resetPassword: async ({ email }) => {
    set({ authError: null });
    // Get the current origin for redirect URL
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    if (error) {
      set({ authError: error.message });
      throw error;
    }
  },
}));

