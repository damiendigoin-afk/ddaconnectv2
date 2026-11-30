import { describe, expect, it, vi } from "vitest";

let calls = 0;
let release: (v: unknown) => void = () => {};
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/upload-tracker", () => ({ uploadsPending: () => 0, uploadsFailed: () => 0 }));
vi.mock("@/lib/tour-close.functions", () => ({
  closeTour: () => {
    calls++;
    return new Promise((r) => {
      release = () => r({ closed: true, notified: true, error: "", recipients: ["a"], photoCount: 0 });
    });
  },
}));
vi.stubGlobal("window", { location: { origin: "https://x.test" } });

import { finishTour, isTourFinishing } from "../tour-finish";

describe("clôture TDV : verrou synchrone dès le premier clic", () => {
  it("double clic => une seule clôture, état en cours jusqu'au résultat, reprise possible ensuite", async () => {
    const args = { tourId: "t1", userId: "u", userName: "E" };
    const a = finishTour(args);
    const b = finishTour(args);
    expect(isTourFinishing("t1")).toBe(true);
    expect(calls).toBe(1);
    release(null);
    expect(await a).toBe(true);
    expect(await b).toBe(true);
    expect(isTourFinishing("t1")).toBe(false);
    const c = finishTour(args);
    expect(calls).toBe(2);
    release(null);
    await c;
  });
});
