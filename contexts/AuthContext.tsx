"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";

import { getSupabaseClient } from "../lib/supabaseClient";

type AuthContextValue = {
  session: Session | null;
  user: User | null;
  isReady: boolean;
  signInWithPassword: (email: string, password: string) => Promise<{ error: string | null }>;
  signUpWithPassword: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null; needsEmailConfirmation: boolean }>;
  signInWithGoogle: () => Promise<{ error: string | null }>;
  signOut: () => Promise<{ error: string | null }>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const getTopLevelCleanupPath = (pathname: string) => {
  const normalizedPath = pathname.toLowerCase();

  if (normalizedPath === "/figma" || normalizedPath === "/figma/" || normalizedPath === "/figma/index.html") {
    return "/";
  }

  if (
    normalizedPath === "/figma-mobile" ||
    normalizedPath === "/figma-mobile/" ||
    normalizedPath === "/figma-mobile/index.html"
  ) {
    return "/mobile";
  }

  return null;
};

const getOAuthRedirectUrl = () => {
  if (typeof window === "undefined") {
    return undefined;
  }

  return `${window.location.origin}/`;
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => getSupabaseClient(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const loadSession = async () => {
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        const errorParam = url.searchParams.get("error");

        if (code || errorParam) {
          if (code) {
            const { error } = await supabase.auth.exchangeCodeForSession(code);
            if (error) {
              console.warn("[auth] OAuth code exchange failed", error);
            }
          }
        }

        if (url.search.length > 0) {
          const isTopLevel = window.top === window;
          const cleanupPath = getTopLevelCleanupPath(url.pathname);

          if (isTopLevel && cleanupPath) {
            const nextUrl = `${window.location.origin}${cleanupPath}${url.hash}`;
            window.location.replace(nextUrl);
            return;
          }

          url.search = "";
          const nextPath = `${url.pathname}${url.hash}`;
          window.history.replaceState({}, "", nextPath);
        }
      }

      const { data, error } = await supabase.auth.getSession();
      if (!isMounted) {
        return;
      }
      if (error) {
        console.warn("[auth] Failed to load session", error);
      }
      setSession(data.session ?? null);
      setUser(data.session?.user ?? null);
      setIsReady(true);
    };

    void loadSession();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setUser(nextSession?.user ?? null);
      setIsReady(true);
    });

    return () => {
      isMounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [supabase]);

  const signInWithPassword = useCallback(
    async (email: string, password: string) => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return { error: error?.message ?? null };
    },
    [supabase],
  );

  const signUpWithPassword = useCallback(
    async (email: string, password: string) => {
      const redirectTo = getOAuthRedirectUrl();
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        ...(redirectTo ? { options: { emailRedirectTo: redirectTo } } : {}),
      });
      return {
        error: error?.message ?? null,
        needsEmailConfirmation: !error && !data.session,
      };
    },
    [supabase],
  );

  const signInWithGoogle = useCallback(async () => {
    const redirectTo = getOAuthRedirectUrl();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        ...(redirectTo ? { redirectTo } : {}),
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
        skipBrowserRedirect: true,
      },
    });

    if (error) {
      return { error: error.message };
    }

    if (data?.url && typeof window !== "undefined") {
      try {
        const target = window.top ?? window;
        target.location.assign(data.url);
      } catch {
        window.location.assign(data.url);
      }
    }

    return { error: null };
  }, [supabase]);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    return { error: error?.message ?? null };
  }, [supabase]);

  const value = useMemo(
    () => ({
      session,
      user,
      isReady,
      signInWithPassword,
      signUpWithPassword,
      signInWithGoogle,
      signOut,
    }),
    [isReady, session, signInWithGoogle, signInWithPassword, signOut, signUpWithPassword, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
