import { beforeEach, describe, expect, it, vi } from "vitest";

type QueryResponse = {
  data: Array<{ role: unknown }> | null;
  error: Error | null;
};

const supabaseAdminMock = {
  from: vi.fn(),
};

vi.mock("../../src/infra/supabaseAdmin.js", () => ({
  supabaseAdmin: supabaseAdminMock,
}));

const setSupabaseResponses = (responses: QueryResponse[]) => {
  const queue = [...responses];

  supabaseAdminMock.from.mockImplementation(() => {
    const response = queue.shift() ?? { data: [], error: null };
    const builder: {
      select: ReturnType<typeof vi.fn>;
      eq: ReturnType<typeof vi.fn>;
      is: ReturnType<typeof vi.fn>;
      ilike: ReturnType<typeof vi.fn>;
      then: Promise<QueryResponse>["then"];
    } = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      is: vi.fn(() => builder),
      ilike: vi.fn(() => builder),
      then: (resolve, reject) => Promise.resolve(response).then(resolve, reject),
    };

    return builder;
  });
};

describe("AccessService.resolveCompanyAccess", () => {
  beforeEach(() => {
    supabaseAdminMock.from.mockReset();
  });

  it("returns the highest role across user, email, and domain matches", async () => {
    setSupabaseResponses([
      { data: [{ role: "viewer" }], error: null },
      { data: [{ role: "moderator" }], error: null },
      { data: [{ role: "admin" }], error: null },
    ]);

    const { AccessService } = await import("../../src/services/accessService.js");
    const service = new AccessService();
    const access = await service.resolveCompanyAccess("company-id", "user-id", "user@company.com");

    expect(access).toEqual({
      role: "admin",
      canWrite: true,
    });
    expect(supabaseAdminMock.from).toHaveBeenCalledTimes(3);
  });

  it("returns null when no valid roles are resolved", async () => {
    setSupabaseResponses([
      { data: [{ role: "invalid-role" }], error: null },
      { data: [], error: null },
      { data: [], error: null },
    ]);

    const { AccessService } = await import("../../src/services/accessService.js");
    const service = new AccessService();
    const access = await service.resolveCompanyAccess("company-id", "user-id", "user@company.com");

    expect(access).toBeNull();
  });

  it("runs only user lookup when email is missing", async () => {
    setSupabaseResponses([{ data: [{ role: "moderator" }], error: null }]);

    const { AccessService } = await import("../../src/services/accessService.js");
    const service = new AccessService();
    const access = await service.resolveCompanyAccess("company-id", "user-id", null);

    expect(access).toEqual({
      role: "moderator",
      canWrite: true,
    });
    expect(supabaseAdminMock.from).toHaveBeenCalledTimes(1);
  });

  it("throws when user lookup fails", async () => {
    setSupabaseResponses([{ data: null, error: new Error("db down") }]);

    const { AccessService } = await import("../../src/services/accessService.js");
    const service = new AccessService();

    await expect(service.resolveCompanyAccess("company-id", "user-id", "user@company.com")).rejects.toThrow(
      "db down",
    );
  });
});

