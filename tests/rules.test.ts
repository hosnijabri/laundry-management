import { describe, expect, it } from "vitest";
import {
  SERVICE_ROUTES,
  assertMoveAllowed,
  canMarkReady,
  canUndo,
  defaultDueAt,
  deriveStatus,
  fillTemplate,
  firstProcessingStage,
  formatMoney,
  garmentCode,
  inspectionOk,
  isLate,
  itemPriceMillimes,
  localDateKey,
  normalizePhone,
  normalizeRackSlot,
  parseSearch,
  splitByShares,
  startOfLocalDay,
  whatsappLink,
  type Stage,
} from "@/lib/rules";
import { can } from "@/lib/permissions";

describe("garment codes (rule 2)", () => {
  it("pads the sequence to two digits", () => {
    expect(garmentCode(1001, 3)).toBe("1001-03");
    expect(garmentCode(1001, 12)).toBe("1001-12");
  });
});

describe("pricing (rule 3, rule 14)", () => {
  it("applies service multiplier and express ×1.5 in millimes", () => {
    expect(itemPriceMillimes(3000, 1, false)).toBe(3000);
    expect(itemPriceMillimes(3000, 1, true)).toBe(4500);
    expect(itemPriceMillimes(3500, 1.5, true)).toBe(7875);
    expect(itemPriceMillimes(2333, 1, true)).toBe(3500); // 3499.5 rounds half up
  });
  it("splits multi-piece prices exactly", () => {
    expect(splitByShares(12000, [0.6, 0.4])).toEqual([7200, 4800]);
    const parts = splitByShares(10001, [1 / 3, 1 / 3, 1 / 3]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10001);
  });
  it("formats with 3 decimals", () => {
    expect(formatMoney("12.5")).toBe("12.500");
    expect(formatMoney(0.1 + 0.2)).toBe("0.300");
  });
});

describe("inspection (rule 4)", () => {
  it("needs a condition or explicit 'inspected, no remarks'", () => {
    expect(inspectionOk(false, [{ conditions: [] }])).toBe(false);
    expect(inspectionOk(true, [{ conditions: [] }])).toBe(true);
    expect(inspectionOk(false, [{ conditions: [] }, { conditions: ["stain"] }])).toBe(true);
  });
});

describe("due date (rule 5)", () => {
  it("is +48h, or +24h when express", () => {
    const r = new Date("2026-01-01T10:00:00Z");
    expect(defaultDueAt(r, false).toISOString()).toBe("2026-01-03T10:00:00.000Z");
    expect(defaultDueAt(r, true).toISOString()).toBe("2026-01-02T10:00:00.000Z");
  });
});

describe("stage moves (rule 6)", () => {
  const route = SERVICE_ROUTES.WASH_IRON;
  const item = (currentStage: Stage, onHold = false) => ({ route, currentStage, onHold });

  it("allows only the next stage", () => {
    expect(() => assertMoveAllowed(item("WAITING"), "WASHING")).not.toThrow();
    expect(() => assertMoveAllowed(item("WAITING"), "DRYING")).toThrow("invalid_stage_move");
    expect(() => assertMoveAllowed(item("WASHING"), "WAITING")).toThrow("invalid_stage_move");
  });
  it("allows one step back only from QC", () => {
    expect(() => assertMoveAllowed(item("QC"), "IRONING")).not.toThrow();
    expect(() => assertMoveAllowed(item("IRONING"), "DRYING")).toThrow();
  });
  it("blocks held, finished and READY moves", () => {
    expect(() => assertMoveAllowed(item("WASHING", true), "DRYING")).toThrow("item_on_hold");
    expect(() => assertMoveAllowed(item("READY"), "COLLECTED")).toThrow("item_finished");
    expect(() => assertMoveAllowed(item("QC"), "READY")).toThrow("use_ready_gate");
  });
  it("respects each service route", () => {
    const dc = { route: SERVICE_ROUTES.DRY_CLEAN, currentStage: "WAITING" as Stage, onHold: false };
    expect(() => assertMoveAllowed(dc, "DRY_CLEANING")).not.toThrow();
    expect(() => assertMoveAllowed(dc, "WASHING")).toThrow();
    expect(firstProcessingStage(SERVICE_ROUTES.IRON_ONLY)).toBe("IRONING");
  });
});

describe("undo (rule 7)", () => {
  const t = new Date("2026-01-01T10:00:00Z");
  const ev = { userId: "u1", createdAt: t, undoneAt: null };
  it("same user within 10 s", () => {
    expect(canUndo(ev, { id: "u1", role: "WORKER" }, new Date(t.getTime() + 9_000))).toBe(true);
    expect(canUndo(ev, { id: "u1", role: "WORKER" }, new Date(t.getTime() + 11_000))).toBe(false);
    expect(canUndo(ev, { id: "u2", role: "WORKER" }, new Date(t.getTime() + 1_000))).toBe(false);
  });
  it("owner can revert any time, but not twice", () => {
    expect(canUndo(ev, { id: "o", role: "OWNER" }, new Date(t.getTime() + 86_400_000))).toBe(true);
    expect(canUndo({ ...ev, undoneAt: t }, { id: "o", role: "OWNER" }, t)).toBe(false);
  });
});

describe("ready gate (rules 8, 9)", () => {
  it("requires all items at QC and none on hold", () => {
    expect(canMarkReady([{ currentStage: "QC", onHold: false }])).toBe(true);
    expect(canMarkReady([{ currentStage: "QC", onHold: false }, { currentStage: "IRONING", onHold: false }])).toBe(false);
    expect(canMarkReady([{ currentStage: "QC", onHold: true }])).toBe(false);
    expect(canMarkReady([])).toBe(false);
  });
  it("normalises rack slots", () => {
    expect(normalizeRackSlot("b12")).toBe("B-12");
    expect(normalizeRackSlot(" B-12 ")).toBe("B-12");
    expect(normalizeRackSlot("12")).toBeNull();
  });
});

describe("search (rule 11)", () => {
  it("parses garment, order and phone queries", () => {
    expect(parseSearch("1001-3")).toEqual({ kind: "garment", code: "1001-03", orderNumber: 1001 });
    expect(parseSearch("1001-03")).toEqual({ kind: "garment", code: "1001-03", orderNumber: 1001 });
    expect(parseSearch("1001")).toEqual({ kind: "order", orderNumber: 1001, raw: "1001" });
    expect(parseSearch("20 000 001")).toEqual({ kind: "phone", phone: "20000001" });
    expect(parseSearch("+216 20000001")).toEqual({ kind: "phone", phone: "20000001" });
    expect(parseSearch("abc")).toEqual({ kind: "none" });
    expect(parseSearch("http://192.168.1.11:3001/t/ECE0C9F1-5f9b-4ab0-847d-62b4681e33c7")).toEqual({
      kind: "track",
      token: "ece0c9f1-5f9b-4ab0-847d-62b4681e33c7",
    });
    expect(parseSearch("https://shop.tn/c/ece0c9f1-5f9b-4ab0-847d-62b4681e33c7")).toEqual({ kind: "none" });
  });
});

describe("phones (rule 12)", () => {
  it("normalises Tunisian numbers", () => {
    expect(normalizePhone("20 000 001")).toBe("20000001");
    expect(normalizePhone("00216 20 000 002")).toBe("20000002");
    expect(normalizePhone("+21620000002")).toBe("20000002");
    expect(normalizePhone("1234567")).toBeNull();
    expect(normalizePhone("02145678")).toBeNull();
  });
  it("builds wa.me links", () => {
    expect(whatsappLink("20000001", "Hi & bye")).toBe("https://wa.me/21620000001?text=Hi%20%26%20bye");
    expect(fillTemplate("{name} #{order} {x}", { name: "Amine", order: 1001 })).toBe("Amine #1001 {x}");
  });
});

describe("status (rule 13)", () => {
  const base = { readyAt: null, collectedAt: null, items: [{ onHold: false }] };
  it("derives status", () => {
    expect(deriveStatus(base)).toBe("IN_PROGRESS");
    expect(deriveStatus({ ...base, items: [{ onHold: true }] })).toBe("ON_HOLD");
    expect(deriveStatus({ ...base, readyAt: new Date() })).toBe("READY");
    expect(deriveStatus({ ...base, readyAt: new Date(), collectedAt: new Date() })).toBe("COLLECTED");
  });
  it("flags late orders only while not ready", () => {
    const now = new Date("2026-01-05T00:00:00Z");
    const due = new Date("2026-01-04T00:00:00Z");
    expect(isLate({ dueAt: due, readyAt: null, collectedAt: null }, now)).toBe(true);
    expect(isLate({ dueAt: due, readyAt: now, collectedAt: null }, now)).toBe(false);
  });
});

describe("local day (Tunis, UTC+1)", () => {
  it("cuts days at local midnight", () => {
    const d = new Date("2026-03-10T23:30:00Z"); // 00:30 on the 11th in Tunis
    expect(localDateKey(d)).toBe("2026-03-11");
    expect(startOfLocalDay(d).toISOString()).toBe("2026-03-10T23:00:00.000Z");
  });
});

describe("permissions (§4)", () => {
  it("matches the matrix", () => {
    expect(can("WORKER", "garment.move")).toBe(true);
    expect(can("WORKER", "money.view")).toBe(false);
    expect(can("RECEPTION", "price.override")).toBe(false);
    expect(can("MANAGER", "dashboard.view")).toBe(true);
    expect(can("MANAGER", "settings.manage")).toBe(false);
    expect(can("MANAGER", "history.revert")).toBe(false);
    expect(can("OWNER", "credit.grant")).toBe(true);
  });
});
