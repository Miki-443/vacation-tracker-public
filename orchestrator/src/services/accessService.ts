import { supabaseAdmin } from "../infra/supabaseAdmin.js";
import type { MemberRole } from "../contracts/control.js";

const roleWeight: Record<MemberRole, number> = {
  viewer: 1,
  moderator: 2,
  admin: 3,
};

const maxRole = (roles: MemberRole[]): MemberRole | null => {
  if (roles.length === 0) {
    return null;
  }
  return roles.sort((left, right) => roleWeight[right] - roleWeight[left])[0] ?? null;
};

const normalizeRole = (value: unknown): MemberRole | null => {
  if (value === "viewer" || value === "moderator" || value === "admin") {
    return value;
  }
  return null;
};

export type CompanyAccess = {
  role: MemberRole;
  canWrite: boolean;
};

export class AccessService {
  async resolveCompanyAccess(
    companyId: string,
    userId: string,
    userEmail: string | null,
  ): Promise<CompanyAccess | null> {
    const roles: MemberRole[] = [];

    const { data: byUserId, error: byUserIdError } = await supabaseAdmin
      .from("company_members")
      .select("role")
      .eq("company_id", companyId)
      .eq("user_id", userId);
    if (byUserIdError) {
      throw byUserIdError;
    }
    byUserId?.forEach((entry) => {
      const role = normalizeRole(entry.role);
      if (role) {
        roles.push(role);
      }
    });

    if (userEmail) {
      const normalizedEmail = userEmail.trim().toLowerCase();
      const domain = normalizedEmail.split("@")[1] ?? null;

      const { data: byEmail, error: byEmailError } = await supabaseAdmin
        .from("company_members")
        .select("role")
        .eq("company_id", companyId)
        .is("user_id", null)
        .ilike("email", normalizedEmail);
      if (byEmailError) {
        throw byEmailError;
      }
      byEmail?.forEach((entry) => {
        const role = normalizeRole(entry.role);
        if (role) {
          roles.push(role);
        }
      });

      if (domain) {
        const { data: byDomain, error: byDomainError } = await supabaseAdmin
          .from("company_members")
          .select("role")
          .eq("company_id", companyId)
          .is("user_id", null)
          .eq("email", `*@${domain}`);
        if (byDomainError) {
          throw byDomainError;
        }
        byDomain?.forEach((entry) => {
          const role = normalizeRole(entry.role);
          if (role) {
            roles.push(role);
          }
        });
      }
    }

    const role = maxRole(roles);
    if (!role) {
      return null;
    }

    return {
      role,
      canWrite: role === "moderator" || role === "admin",
    };
  }
}
