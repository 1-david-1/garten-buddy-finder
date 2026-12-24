import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc } }));
const { clearSettingsCache, getPublicSettings } = await import("@/lib/server/app-status.server");

describe("getPublicSettings", () => {
  beforeEach(() => {
    clearSettingsCache();
    rpc.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  it("liest den Wartungsschalter und fragt danach 30 Sekunden nicht erneut", async () => {
    rpc.mockResolvedValue({ data: { maintenanceMode: true, registrationEnabled: false, maxGigBudgetCents: 100 }, error: null });
    expect((await getPublicSettings(1_000)).maintenanceMode).toBe(true);
    await getPublicSettings(30_000);
    expect(rpc).toHaveBeenCalledTimes(1);
    await getPublicSettings(31_001);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
  it("legt die Seite nicht lahm, wenn die Einstellungen nicht lesbar sind", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "timeout" } });
    expect((await getPublicSettings(1_000)).maintenanceMode).toBe(false);
  });
});
