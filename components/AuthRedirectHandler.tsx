"use client";

import { useEffect } from "react";

import { getSupabaseClient } from "../lib/supabaseClient";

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

export default function AuthRedirectHandler() {
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const url = new URL(window.location.href);
    const code = url.searchParams.get("code");
    const errorParam = url.searchParams.get("error");

    if (!code && !errorParam) {
      return;
    }

    if (code) {
      try {
        const supabase = getSupabaseClient();
        supabase.auth.exchangeCodeForSession(code).catch((error) => {
          console.warn("[auth] OAuth code exchange failed", error);
        });
      } catch (error) {
        console.warn("[auth] Supabase client not configured", error);
      }
    }

    const isTopLevel = window.top === window;
    const cleanupPath = getTopLevelCleanupPath(url.pathname);

    if (isTopLevel && cleanupPath) {
      window.location.replace(`${window.location.origin}${cleanupPath}${url.hash}`);
      return;
    }

    url.search = "";
    window.history.replaceState({}, "", `${url.pathname}${url.hash}`);
  }, []);

  return null;
}
