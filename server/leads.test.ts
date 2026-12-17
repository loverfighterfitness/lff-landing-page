import { describe, expect, it, vi, beforeEach } from "vitest";

process.env.ADMIN_PASSWORD = "test-admin";
import type { TrpcContext } from "./_core/context";

// Mock DB and notification so tests run without a real database
vi.mock("./db", () => ({
  insertLead: vi.fn().mockResolvedValue(undefined),
  getLeads: vi.fn().mockResolvedValue([]),
  leadExists: vi.fn().mockResolvedValue(false),
  getAndroidList: vi.fn().mockResolvedValue([]),
  ANDROID_LIST_SOURCE: "android_list",
}));

vi.mock("./_core/notification", () => ({
  notifyOwner: vi.fn().mockResolvedValue(true),
}));

import { appRouter } from "./routers";
import { insertLead, getLeads, leadExists } from "./db";
import { notifyOwner } from "./_core/notification";

function createPublicCtx(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

function createAdminCtx(): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "admin-user",
      email: "levi@lff.com",
      name: "Levi",
      loginMethod: "manus",
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: { "x-admin-key": "test-admin" } } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

function createUserCtx(): TrpcContext {
  return {
    user: {
      id: 2,
      openId: "regular-user",
      email: "user@example.com",
      name: "Regular User",
      loginMethod: "manus",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

describe("leads.joinAndroidList", () => {
  const from = (ip: string): TrpcContext => ({ ...createPublicCtx(), req: { protocol: "https", headers: { "x-real-ip": ip } } as unknown as TrpcContext["req"] });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(leadExists).mockResolvedValue(false);
  });

  it("saves the whole email, with a key that fits the column, and doesn't ping Levi", async () => {
    const email = "a.very.long.address.for.someone@a-long-domain.example.com";
    await appRouter.createCaller(from("1.1.1.1")).leads.joinAndroidList({ email: ` ${email.toUpperCase()} ` });
    const row = vi.mocked(insertLead).mock.calls[0][0];
    expect(row).toMatchObject({ message: email, source: "android_list", contactMethod: "email" });
    expect(row.phone.length).toBeLessThanOrEqual(30);
    expect(notifyOwner).not.toHaveBeenCalled();
  });

  it("says yes to a repeat without saving it twice", async () => {
    vi.mocked(leadExists).mockResolvedValue(true);
    await expect(appRouter.createCaller(from("1.1.1.2")).leads.joinAndroidList({ email: "kim@example.com" })).resolves.toEqual({ success: true });
    expect(insertLead).not.toHaveBeenCalled();
  });

  it("rejects something that isn't an email", async () => {
    await expect(appRouter.createCaller(from("1.1.1.3")).leads.joinAndroidList({ email: "kim" })).rejects.toThrow();
  });

  it("stops one address flooding the list", async () => {
    const caller = appRouter.createCaller(from("1.1.1.4"));
    for (let i = 0; i < 10; i++) await caller.leads.joinAndroidList({ email: `a${i}@example.com` });
    await expect(caller.leads.joinAndroidList({ email: "b@example.com" })).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
  });

  it("only shows the list to the admin", async () => {
    await expect(appRouter.createCaller(createPublicCtx()).leads.androidList()).rejects.toThrow();
    await expect(appRouter.createCaller(createAdminCtx()).leads.androidList()).resolves.toEqual([]);
  });
});

describe("leads.submit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves a valid lead with phone and notifies owner", async () => {
    const caller = appRouter.createCaller(createPublicCtx());

    const result = await caller.leads.submit({
      name: "Ruby Smith",
      phone: "0412 345 678",
      goal: "comp_prep",
      message: "Looking to do my first comp",
    });

    expect(result).toEqual({ success: true });
    expect(insertLead).toHaveBeenCalledOnce();
    expect(insertLead).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Ruby Smith",
        phone: "0412 345 678",
        goal: "comp_prep",
        message: "Looking to do my first comp",
        source: "landing_page",
      })
    );
    expect(notifyOwner).toHaveBeenCalledOnce();
    expect(notifyOwner).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "New Lead: Ruby Smith",
      })
    );
  });

  it("notification content includes phone number", async () => {
    const caller = appRouter.createCaller(createPublicCtx());

    await caller.leads.submit({
      name: "Jake Brown",
      phone: "0487 654 321",
      goal: "build_muscle",
    });

    expect(notifyOwner).toHaveBeenCalledWith(
      expect.objectContaining({
        content: expect.stringContaining("0487 654 321"),
      })
    );
  });

  it("saves a lead without an optional message", async () => {
    const caller = appRouter.createCaller(createPublicCtx());

    const result = await caller.leads.submit({
      name: "Jake Brown",
      phone: "0487654321",
      goal: "build_muscle",
    });

    expect(result).toEqual({ success: true });
    expect(insertLead).toHaveBeenCalledWith(
      expect.objectContaining({
        message: null,
      })
    );
  });

  it("rejects phone number that is too short", async () => {
    const caller = appRouter.createCaller(createPublicCtx());

    await expect(
      caller.leads.submit({
        name: "Test User",
        phone: "123",
        goal: "strength",
      })
    ).rejects.toThrow();
  });

  it("rejects name that is too short", async () => {
    const caller = appRouter.createCaller(createPublicCtx());

    await expect(
      caller.leads.submit({
        name: "A",
        phone: "0412345678",
        goal: "general_fitness",
      })
    ).rejects.toThrow();
  });

  it("throws INTERNAL_SERVER_ERROR when DB insert fails", async () => {
    vi.mocked(insertLead).mockRejectedValueOnce(new Error("DB connection failed"));
    const caller = appRouter.createCaller(createPublicCtx());

    await expect(
      caller.leads.submit({
        name: "Test User",
        phone: "0412345678",
        goal: "lose_weight",
      })
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
});

describe("leads.list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows admin to list leads", async () => {
    const mockLeads = [
      {
        id: 1,
        name: "Ruby Smith",
        phone: "0412 345 678",
        goal: "comp_prep" as const,
        message: null,
        source: "landing_page",
        createdAt: new Date(),
      },
    ];
    vi.mocked(getLeads).mockResolvedValueOnce(mockLeads);

    const caller = appRouter.createCaller(createAdminCtx());
    const result = await caller.leads.list();

    expect(result).toEqual(mockLeads);
    expect(getLeads).toHaveBeenCalledOnce();
  });

  it("throws UNAUTHORIZED for users without the admin password", async () => {
    const caller = appRouter.createCaller(createUserCtx());

    await expect(caller.leads.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("throws UNAUTHORIZED for unauthenticated users", async () => {
    const caller = appRouter.createCaller(createPublicCtx());

    await expect(caller.leads.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("leads.importSnap", () => {
  const snap = { name: "Test Lead", phone: "0400 000 000", notes: "Discovery session", bookedBy: "Allana" };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves a new Snap lead with the snap source", async () => {
    const caller = appRouter.createCaller(createAdminCtx());
    const result = await caller.leads.importSnap(snap);

    expect(result).toEqual({ created: true });
    expect(insertLead).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Test Lead", phone: "0400 000 000", source: "snap_call_sheet" })
    );
  });

  it("skips a lead that's already been imported", async () => {
    vi.mocked(leadExists).mockResolvedValueOnce(true);
    const caller = appRouter.createCaller(createAdminCtx());

    expect(await caller.leads.importSnap(snap)).toEqual({ created: false });
    expect(insertLead).not.toHaveBeenCalled();
  });

  it("throws UNAUTHORIZED without the admin password", async () => {
    const caller = appRouter.createCaller(createPublicCtx());
    await expect(caller.leads.importSnap(snap)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});
