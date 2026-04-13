"use client";

import { useEffect, useId, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Chrome, Eye, EyeOff, Loader2 } from "lucide-react";

import { useAuth } from "../../../contexts/AuthContext";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";

type AuthModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const emailPlaceholder = "you@company.com";
const modalOverlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  background: "rgba(2, 6, 23, 0.55)",
  zIndex: 2000,
};

const modalCardStyle: CSSProperties = {
  position: "fixed",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: "min(480px, calc(100% - 32px))",
  background: "#ffffff",
  border: "1px solid rgba(148, 163, 184, 0.4)",
  borderRadius: 18,
  boxShadow: "0 28px 80px rgba(15, 23, 42, 0.25)",
  padding: "20px",
  zIndex: 2010,
};

const passwordToggleStyle: CSSProperties = {
  position: "absolute",
  right: 12,
  top: "50%",
  transform: "translateY(-50%)",
};

export function AuthModal({ open, onOpenChange }: AuthModalProps) {
  const { user, isReady, signInWithPassword, signUpWithPassword, signInWithGoogle } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  const submitLabel = useMemo(
    () => (mode === "login" ? "Sign in" : "Create account"),
    [mode],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    setError(null);
    setNotice(null);
  }, [open, mode]);

  useEffect(() => {
    if (open && user) {
      onOpenChange(false);
    }
  }, [open, onOpenChange, user]);

  useEffect(() => {
    if (!open || typeof document === "undefined") {
      return;
    }

    const { style } = document.body;
    const previousOverflow = style.overflow;
    style.overflow = "hidden";

    return () => {
      style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open || typeof window === "undefined") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onOpenChange, open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter both email and password.");
      return;
    }

    setIsSubmitting(true);

    if (mode === "login") {
      const { error: signInError } = await signInWithPassword(trimmedEmail, password);
      if (signInError) {
        setError(signInError);
      }
    } else {
      const { error: signUpError, needsEmailConfirmation } = await signUpWithPassword(
        trimmedEmail,
        password,
      );
      if (signUpError) {
        setError(signUpError);
      } else if (needsEmailConfirmation) {
        setNotice("Check your email to confirm the signup.");
      }
    }

    setIsSubmitting(false);
  };

  const handleGoogleAuth = async () => {
    setError(null);
    setNotice(null);
    setIsSubmitting(true);

    const { error: oauthError } = await signInWithGoogle();
    if (oauthError) {
      setError(oauthError);
      setIsSubmitting(false);
      return;
    }

    setIsSubmitting(false);
  };

  if (!open) {
    return null;
  }

  return createPortal(
    <div>
      <div style={modalOverlayStyle} onClick={() => onOpenChange(false)} />
      <div
        style={modalCardStyle}
        className="grid gap-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div className="flex flex-col gap-1 text-left">
          <h2 id={titleId} className="text-2xl font-semibold text-gray-900">
            Welcome back
          </h2>
          <p id={descriptionId} className="text-sm text-gray-500">
            Authenticate with email or continue with Google.
          </p>
        </div>

        <Tabs value={mode} onValueChange={(value) => setMode(value as "login" | "signup")}>
          <TabsList className="w-full">
            <TabsTrigger value="login">Login</TabsTrigger>
            <TabsTrigger value="signup">Sign up</TabsTrigger>
          </TabsList>
        </Tabs>

        <form onSubmit={handleSubmit} className="grid gap-3">
          <div className="grid gap-1.5">
            <label className="text-xs font-semibold text-gray-600" htmlFor="auth-email">
              Email
            </label>
            <Input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder={emailPlaceholder}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={!isReady || isSubmitting}
            />
          </div>

          <div className="grid gap-1.5">
            <label className="text-xs font-semibold text-gray-600" htmlFor="auth-password">
              Password
            </label>
            <div style={{ position: "relative" }}>
              <Input
                id="auth-password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="••••••••"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                disabled={!isReady || isSubmitting}
                className="pr-10"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="text-gray-400 hover:text-gray-600"
                style={passwordToggleStyle}
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={!isReady || isSubmitting}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error ? <p className="text-sm text-red-500">{error}</p> : null}
          {notice ? <p className="text-sm text-emerald-600">{notice}</p> : null}

          <Button type="submit" disabled={!isReady || isSubmitting} className="w-full gap-2">
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitLabel}
          </Button>
        </form>

        <div className="flex items-center gap-3 text-xs text-gray-400">
          <span className="h-px flex-1 bg-gray-200" />
          OR
          <span className="h-px flex-1 bg-gray-200" />
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full gap-2"
          onClick={() => void handleGoogleAuth()}
          disabled={!isReady || isSubmitting}
        >
          <Chrome className="h-4 w-4" />
          Continue with Google
        </Button>
      </div>
    </div>,
    document.body,
  );
}
