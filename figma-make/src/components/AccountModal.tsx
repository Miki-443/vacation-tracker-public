"use client";

import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";

import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { useAuth } from "../../../contexts/AuthContext";
import { getSupabaseClient } from "../../../lib/supabaseClient";

type AccountModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const modalStyles: Record<string, CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.55)",
    zIndex: 2100,
  },
  container: {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "min(520px, calc(100% - 32px))",
    background: "#fdfdfd",
    borderRadius: 18,
    boxShadow: "0 28px 80px rgba(15, 23, 42, 0.22)",
    border: "1px solid #e5e7eb",
    zIndex: 2110,
    display: "flex",
    flexDirection: "column",
    maxHeight: "85vh",
  },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "14px 18px",
    borderBottom: "1px solid #e5e7eb",
    background: "#f6f7fb",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 700,
    color: "#111827",
    letterSpacing: "-0.01em",
  },
  body: {
    padding: "18px 20px 20px",
    display: "flex",
    flexDirection: "column",
    gap: 16,
    overflowY: "auto",
  },
  section: {
    background: "#ffffff",
    border: "1px solid #e5e7eb",
    borderRadius: 14,
    padding: "14px 16px",
    boxShadow: "0 10px 36px rgba(0, 0, 0, 0.06)",
    display: "flex",
    flexDirection: "column",
    gap: 10,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: 700,
    color: "#111827",
  },
  helper: {
    fontSize: 12,
    color: "#6b7280",
  },
};

const passwordToggleStyle: CSSProperties = {
  position: "absolute",
  right: 12,
  top: "50%",
  transform: "translateY(-50%)",
};

export function AccountModal({ open, onOpenChange }: AccountModalProps) {
  const { user, isReady, signOut } = useAuth();
  const supabase = useMemo(() => getSupabaseClient(), []);
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [isSavingEmail, setIsSavingEmail] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  const providers = useMemo(() => {
    if (!user?.app_metadata) {
      return [] as string[];
    }
    const list = user.app_metadata.providers as string[] | undefined;
    if (Array.isArray(list)) {
      return list;
    }
    const single = user.app_metadata.provider as string | undefined;
    return single ? [single] : [];
  }, [user]);

  const isEmailAuth = providers.includes("email");

  useEffect(() => {
    if (!open) {
      return;
    }

    setEmail(user?.email ?? "");
    setNewPassword("");
    setEmailError(null);
    setEmailNotice(null);
    setPasswordError(null);
    setPasswordNotice(null);
  }, [open, user?.email]);

  useEffect(() => {
    if (open && isReady && !user) {
      onOpenChange(false);
    }
  }, [isReady, onOpenChange, open, user]);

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

  const handleEmailUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setEmailError(null);
    setEmailNotice(null);

    if (!isEmailAuth) {
      setEmailError("Email changes are only available for password accounts.");
      return;
    }

    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError("Enter a valid email address.");
      return;
    }

    setIsSavingEmail(true);
    const { error } = await supabase.auth.updateUser({ email: trimmed });
    if (error) {
      setEmailError(error.message);
    } else {
      setEmailNotice("Check your email to confirm the change.");
    }
    setIsSavingEmail(false);
  };

  const handlePasswordUpdate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordNotice(null);

    if (!isEmailAuth) {
      setPasswordError("Password changes are only available for password accounts.");
      return;
    }

    if (!newPassword.trim()) {
      setPasswordError("Enter a new password.");
      return;
    }

    setIsSavingPassword(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      setPasswordError(error.message);
    } else {
      setPasswordNotice("Password updated successfully.");
      setNewPassword("");
    }
    setIsSavingPassword(false);
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    const { error } = await signOut();
    if (error) {
      setPasswordError(error);
    } else {
      onOpenChange(false);
    }
    setIsSigningOut(false);
  };

  if (!open) {
    return null;
  }

  return createPortal(
    <div>
      <div style={modalStyles.backdrop} onClick={() => onOpenChange(false)} />
      <div
        style={modalStyles.container}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <div style={modalStyles.header}>
          <div>
            <div id={titleId} style={modalStyles.headerTitle}>
              Account settings
            </div>
            <div id={descriptionId} style={modalStyles.helper}>
              Manage your profile and authentication details.
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
        <div style={modalStyles.body}>
          <div style={modalStyles.section}>
            <div style={modalStyles.sectionTitle}>Email</div>
            <form onSubmit={handleEmailUpdate} className="grid gap-2">
              <label className="text-xs font-semibold text-gray-600" htmlFor="account-email">
                Current email
              </label>
              <Input
                id="account-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={!isReady || !isEmailAuth || isSavingEmail}
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500">
                  {isEmailAuth
                    ? "We will email you a confirmation link."
                    : "Signed in with Google. Email is managed there."}
                </span>
                <Button type="submit" size="sm" disabled={!isReady || !isEmailAuth || isSavingEmail}>
                  {isSavingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Update email
                </Button>
              </div>
              {emailError ? <p className="text-sm text-red-500">{emailError}</p> : null}
              {emailNotice ? <p className="text-sm text-emerald-600">{emailNotice}</p> : null}
            </form>
          </div>

          <div style={modalStyles.section}>
            <div style={modalStyles.sectionTitle}>Password</div>
            <form onSubmit={handlePasswordUpdate} className="grid gap-2">
              <label className="text-xs font-semibold text-gray-600" htmlFor="account-password">
                New password
              </label>
              <div style={{ position: "relative" }}>
                <Input
                  id="account-password"
                  type={showPassword ? "text" : "password"}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  disabled={!isReady || !isEmailAuth || isSavingPassword}
                  className="pr-10"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="text-gray-400 hover:text-gray-600"
                  style={passwordToggleStyle}
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={!isReady || !isEmailAuth || isSavingPassword}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500">
                  {isEmailAuth
                    ? "Use a strong password with at least 8 characters."
                    : "Password is managed by your Google account."}
                </span>
                <Button type="submit" size="sm" disabled={!isReady || !isEmailAuth || isSavingPassword}>
                  {isSavingPassword ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Update password
                </Button>
              </div>
              {passwordError ? <p className="text-sm text-red-500">{passwordError}</p> : null}
              {passwordNotice ? <p className="text-sm text-emerald-600">{passwordNotice}</p> : null}
            </form>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <Button
              variant="destructive"
              onClick={() => void handleSignOut()}
              disabled={!isReady || isSigningOut}
            >
              {isSigningOut ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Log out
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
