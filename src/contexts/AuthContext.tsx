import React, { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { Session, User } from "@supabase/supabase-js";
import { api } from "../lib/api";

export interface UserProfile {
  id: string;
  username: string;
  full_name: string;
  role: string;
  email?: string;
  has_seen_welcome?: boolean;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  logout: async () => {},
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user);
      } else {
        setLoading(false);
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchProfile = async (currentUser: User) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', currentUser.id)
        .maybeSingle();
      
      if (data) {
        setProfile({
          id: data.id,
          username: data.username || currentUser.email || 'user',
          full_name: data.full_name || 'User',
          role: data.role || 'Admin',
          has_seen_welcome: data.has_seen_welcome ?? false,
        });
      } else {
        // Fallback profile if user is authenticated but not in users table yet
        setProfile({
          id: currentUser.id,
          username: currentUser.email || 'user',
          full_name: currentUser.user_metadata?.full_name || 'User',
          role: currentUser.user_metadata?.role || 'Admin', // Default fallback role
        });
      }
    } catch (e) {
      console.error("Failed to fetch user profile:", e);
      // Fallback
      setProfile({
        id: currentUser.id,
        username: currentUser.email || 'user',
        full_name: currentUser.user_metadata?.full_name || 'User',
        role: currentUser.user_metadata?.role || 'Admin',
      });
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    // Also clear localStorage just in case legacy code checks it
    localStorage.removeItem("triyuga_auth");
    localStorage.removeItem("triyuga_user_role");
    localStorage.removeItem("triyuga_user_fullname");
    localStorage.removeItem("triyuga_username");
    await supabase.auth.signOut();
  };

  return (
    <AuthContext.Provider value={{ session, user, profile, loading, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
