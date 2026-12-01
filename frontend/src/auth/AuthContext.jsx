import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ session: null, loading: Boolean(supabase) });

  useEffect(() => {
    if (!supabase) return;

    let active = true;
    let authEventReceived = false;

    function setSession(session) {
      if (active) setAuth({ session, loading: false });
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      authEventReceived = true;
      setSession(session);
    });

    void supabase.auth.getSession().then(
      ({ data, error }) => { if (!authEventReceived) setSession(error ? null : data.session); },
      () => { if (!authEventReceived) setSession(null); },
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
