"use client";

import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import { Loader2 } from "lucide-react";

import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Switch } from "./ui/switch";
import { Textarea } from "./ui/textarea";
import { useAuth } from "../../../contexts/AuthContext";
import { getSupabaseClient } from "../../../lib/supabaseClient";

type CompanyMember = {
  id: string;
  email: string;
  role: string;
  user_id: string | null;
  created_at: string | null;
};

type ManageAccessModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  companyName: string;
};

const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "yahoo.com",
  "yahoo.co.uk",
  "yahoo.fr",
  "yahoo.de",
  "yahoo.co.jp",
  "ymail.com",
  "rocketmail.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "zoho.com",
  "zohomail.com",
  "gmx.com",
  "gmx.de",
  "mail.com",
  "yandex.ru",
  "yandex.com",
  "ya.ru",
  "mail.ru",
  "bk.ru",
  "inbox.ru",
  "list.ru",
  "rambler.ru",
  "qq.com",
  "163.com",
  "126.com",
  "sina.com",
  "naver.com",
  "daum.net",
  "hanmail.net",
  "fastmail.com",
  "tutanota.com",
  "hey.com",
  "hushmail.com",
]);

const modalStyles: Record<string, CSSProperties> = {
  backdrop: {
    position: "fixed",
    inset: 0,
    background: "rgba(15, 23, 42, 0.55)",
    zIndex: 2200,
  },
  container: {
    position: "fixed",
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    width: "min(680px, calc(100% - 32px))",
    background: "#fdfdfd",
    borderRadius: 18,
    boxShadow: "0 28px 80px rgba(15, 23, 42, 0.22)",
    border: "1px solid #e5e7eb",
    zIndex: 2210,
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
  membersHeader: {
    display: "grid",
    gridTemplateColumns: "1fr 160px 80px",
    gap: 12,
    fontSize: 12,
    fontWeight: 600,
    color: "#6b7280",
  },
  memberRow: {
    display: "grid",
    gridTemplateColumns: "1fr 160px 80px",
    gap: 12,
    alignItems: "center",
  },
};

const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

const parseEmails = (raw: string) => {
  const matches = raw.match(EMAIL_REGEX) ?? [];
  const normalized = matches.map(value => value.trim().toLowerCase());
  return Array.from(new Set(normalized));
};

export function ManageAccessModal({
  open,
  onOpenChange,
  companyId,
  companyName,
}: ManageAccessModalProps) {
  const { user, isReady } = useAuth();
  const supabase = useMemo(() => getSupabaseClient(), []);
  const [inputValue, setInputValue] = useState("");
  const [members, setMembers] = useState<CompanyMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isInviting, setIsInviting] = useState(false);
  const [isSharingDomain, setIsSharingDomain] = useState(false);
  const [roleUpdatingId, setRoleUpdatingId] = useState<string | null>(null);
  const [kickId, setKickId] = useState<string | null>(null);
  const titleId = useId();
  const descriptionId = useId();

  const userDomain = useMemo(() => {
    if (!user?.email) {
      return null;
    }
    const parts = user.email.split("@");
    if (parts.length !== 2) {
      return null;
    }
    return parts[1].toLowerCase();
  }, [user?.email]);

  const isPublicDomain = useMemo(() => {
    if (!userDomain) {
      return false;
    }
    return PUBLIC_EMAIL_DOMAINS.has(userDomain);
  }, [userDomain]);

  const domainShareEmail = useMemo(() => {
    if (!userDomain) {
      return null;
    }
    return `*@${userDomain}`;
  }, [userDomain]);

  const domainShareMember = useMemo(() => {
    if (!domainShareEmail) {
      return null;
    }
    return members.find(
      member =>
        member.user_id === null &&
        member.email.toLowerCase() === domainShareEmail.toLowerCase(),
    ) ?? null;
  }, [domainShareEmail, members]);

  const canShareByDomain = Boolean(user && userDomain && !isPublicDomain);
  const isDomainShareEnabled = Boolean(domainShareMember);

  const sortedMembers = useMemo(() => {
    const clone = [...members];
    clone.sort((a, b) => {
      const aIsDomain = domainShareEmail && a.email === domainShareEmail;
      const bIsDomain = domainShareEmail && b.email === domainShareEmail;
      if (aIsDomain && !bIsDomain) {
        return -1;
      }
      if (!aIsDomain && bIsDomain) {
        return 1;
      }
      return a.email.localeCompare(b.email);
    });
    return clone;
  }, [members, domainShareEmail]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setInputValue("");
    setError(null);
    setNotice(null);
  }, [open, companyId]);

  useEffect(() => {
    if (!open || !companyId || !isReady) {
      return;
    }

    let isActive = true;

    const loadMembers = async () => {
      try {
        setLoading(true);
        setError(null);

        const { data, error: fetchError } = await supabase
          .from("company_members")
          .select("id, email, role, user_id, created_at")
          .eq("company_id", companyId)
          .order("created_at", { ascending: true });

        if (fetchError) {
          throw fetchError;
        }

        if (!isActive) {
          return;
        }

        setMembers(data ?? []);
      } catch (fetchError) {
        if (!isActive) {
          return;
        }

        setError(fetchError instanceof Error ? fetchError.message : "Unable to load members.");
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    };

    loadMembers();

    return () => {
      isActive = false;
    };
  }, [companyId, isReady, open, supabase]);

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

  const handleInvite = async () => {
    if (!companyId) {
      setError("Select a workspace before inviting members.");
      return;
    }

    if (!user) {
      setError("Sign in to invite members.");
      return;
    }

    const parsed = parseEmails(inputValue).filter(email => !email.startsWith("*@"));
    if (parsed.length === 0) {
      setError("Paste at least one valid email address.");
      return;
    }

    const existingEmails = new Set(members.map(member => member.email.toLowerCase()));
    const newEmails = parsed.filter(email => !existingEmails.has(email));

    setIsInviting(true);
    setError(null);
    setNotice(null);

    try {
      const uniqueEmails = Array.from(new Set(parsed));
      const emailToUserId = new Map<string, string>();

      if (uniqueEmails.length > 0) {
        const { data: knownUsers, error: lookupError } = await supabase
          .from("company_members")
          .select("email, user_id")
          .in("email", uniqueEmails)
          .not("user_id", "is", null);

        if (lookupError) {
          console.warn("Failed to resolve user ids for invites.", lookupError);
        } else {
          knownUsers?.forEach(entry => {
            if (entry.user_id) {
              emailToUserId.set(entry.email.toLowerCase(), entry.user_id);
            }
          });
        }
      }

      const membersToUpdate = members.filter(
        member => member.user_id === null && emailToUserId.has(member.email.toLowerCase()),
      );

      if (membersToUpdate.length > 0) {
        await Promise.all(
          membersToUpdate.map(member =>
            supabase
              .from("company_members")
              .update({
                user_id: emailToUserId.get(member.email.toLowerCase()) ?? null,
                email: member.email.toLowerCase(),
              })
              .eq("id", member.id),
          ),
        );

        setMembers(prev =>
          prev.map(member => {
            if (member.user_id) {
              return member;
            }
            const resolvedUserId = emailToUserId.get(member.email.toLowerCase());
            if (!resolvedUserId) {
              return member;
            }
            return { ...member, user_id: resolvedUserId, email: member.email.toLowerCase() };
          }),
        );
      }

      if (newEmails.length === 0) {
        setNotice("All provided emails already have access.");
        setInputValue("");
        return;
      }

      const payload = newEmails.map(email => ({
        company_id: companyId,
        user_id: emailToUserId.get(email) ?? null,
        email,
        role: "viewer",
      }));

      const { data, error: insertError } = await supabase
        .from("company_members")
        .insert(payload)
        .select("id, email, role, user_id, created_at");

      if (insertError) {
        throw insertError;
      }

      setMembers(prev => [...prev, ...(data ?? [])]);
      setInputValue("");
      setNotice("Invites added.");
    } catch (inviteError) {
      setError(inviteError instanceof Error ? inviteError.message : "Failed to invite members.");
    } finally {
      setIsInviting(false);
    }
  };

  const handleDomainShareChange = async (checked: boolean) => {
    if (!companyId || !domainShareEmail) {
      return;
    }

    if (!canShareByDomain) {
      return;
    }

    setIsSharingDomain(true);
    setError(null);
    setNotice(null);

    try {
      if (checked) {
        if (domainShareMember) {
          setIsSharingDomain(false);
          return;
        }

        const { data, error: insertError } = await supabase
          .from("company_members")
          .insert({
            company_id: companyId,
            user_id: null,
            email: domainShareEmail.toLowerCase(),
            role: "viewer",
          })
          .select("id, email, role, user_id, created_at")
          .single();

        if (insertError || !data) {
          throw insertError ?? new Error("Failed to update domain sharing.");
        }

        setMembers(prev => [...prev, data]);
      } else {
        if (!domainShareMember) {
          setIsSharingDomain(false);
          return;
        }

        const { error: deleteError } = await supabase
          .from("company_members")
          .delete()
          .eq("id", domainShareMember.id);

        if (deleteError) {
          throw deleteError;
        }

        setMembers(prev => prev.filter(member => member.id !== domainShareMember.id));
      }
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : "Failed to update sharing.");
    } finally {
      setIsSharingDomain(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: string) => {
    setRoleUpdatingId(memberId);
    setError(null);

    try {
      const { error: updateError } = await supabase
        .from("company_members")
        .update({ role })
        .eq("id", memberId);

      if (updateError) {
        throw updateError;
      }

      setMembers(prev =>
        prev.map(member => (member.id === memberId ? { ...member, role } : member)),
      );
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Failed to update role.");
    } finally {
      setRoleUpdatingId(null);
    }
  };

  const handleKick = async (memberId: string) => {
    setKickId(memberId);
    setError(null);

    try {
      const { error: deleteError } = await supabase
        .from("company_members")
        .delete()
        .eq("id", memberId);

      if (deleteError) {
        throw deleteError;
      }

      setMembers(prev => prev.filter(member => member.id !== memberId));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to remove member.");
    } finally {
      setKickId(null);
    }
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
              Manage access
            </div>
            <div id={descriptionId} style={modalStyles.helper}>
              {companyName}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </div>
        <div style={modalStyles.body}>
          <div style={modalStyles.section}>
            <div style={modalStyles.sectionTitle}>Invite members</div>
            <Textarea
              value={inputValue}
              onChange={event => setInputValue(event.target.value)}
              placeholder="Paste one or multiple emails"
              rows={3}
              disabled={!user || !companyId || isInviting}
            />
            <div className="flex items-center justify-between">
              <span style={modalStyles.helper}>
                {user
                  ? "Separate by commas, spaces, or new lines."
                  : "Sign in to invite new members."}
              </span>
              <Button
                size="sm"
                onClick={() => void handleInvite()}
                disabled={!user || !companyId || isInviting}
              >
                {isInviting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Invite
              </Button>
            </div>
            {error ? <p className="text-sm text-red-500">{error}</p> : null}
            {notice ? <p className="text-sm text-emerald-600">{notice}</p> : null}
          </div>

          <div style={modalStyles.section}>
            <div style={modalStyles.sectionTitle}>Domain sharing</div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-medium text-gray-700">
                  Share viewer access between all {domainShareEmail ?? "<@domain>"} users
                </div>
                <div style={modalStyles.helper}>
                  {canShareByDomain
                    ? "Adds a viewer entry for your entire domain."
                    : "Disabled for public email domains."}
                </div>
              </div>
              <Switch
                checked={isDomainShareEnabled}
                onCheckedChange={checked => void handleDomainShareChange(checked)}
                disabled={!canShareByDomain || isSharingDomain}
              />
            </div>
          </div>

          <div style={modalStyles.section}>
            <div style={modalStyles.sectionTitle}>Members</div>
            <div style={modalStyles.membersHeader}>
              <span>Email</span>
              <span>Role</span>
              <span>Kick</span>
            </div>
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading members...
              </div>
            ) : (
              sortedMembers.map(member => {
                const isDomainEntry = Boolean(
                  domainShareEmail &&
                    member.user_id === null &&
                    member.email.toLowerCase() === domainShareEmail.toLowerCase()
                );
                const isUpdating = roleUpdatingId === member.id;
                const isKicking = kickId === member.id;

                return (
                  <div key={member.id} style={modalStyles.memberRow}>
                    <div className="text-sm text-gray-700">{member.email}</div>
                    <Select
                      value={member.role}
                      onValueChange={value => void handleRoleChange(member.id, value)}
                      disabled={isUpdating || isDomainEntry}
                    >
                      <SelectTrigger className="h-8">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent style={{ zIndex: 3000 }}>
                        <SelectItem value="viewer">viewer</SelectItem>
                        <SelectItem value="moderator">moderator</SelectItem>
                        <SelectItem value="admin">admin</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      size="sm"
                      variant="destructive"
                      className="h-8"
                      onClick={() => void handleKick(member.id)}
                      disabled={isKicking || isDomainEntry}
                    >
                      {isKicking ? <Loader2 className="h-4 w-4 animate-spin" /> : "Kick"}
                    </Button>
                  </div>
                );
              })
            )}
            {!loading && sortedMembers.length === 0 ? (
              <div className="text-sm text-gray-500">No members yet.</div>
            ) : null}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
