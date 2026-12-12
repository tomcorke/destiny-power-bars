import { describe, expect, it } from "vitest";

import { ORDERED_ITEM_SLOTS } from "../../constants";
import { JoinedItemDefinition } from "../items/joined-item";

import { buildProgressionHints } from "./progression-hints";

const makeSlotMap = (
  powerBySlot: Partial<Record<string, number>> = {},
  tierBySlot: Partial<Record<string, number>> = {}
) =>
  Object.fromEntries(
    ORDERED_ITEM_SLOTS.map((slotName) => [
      slotName,
      {
        itemInstanceId: `id-${slotName}`,
        slotName,
        name: `Item ${slotName}`,
        power: powerBySlot[slotName] ?? 410,
        gearTier: tierBySlot[slotName] ?? 5,
        isExotic: slotName === "head",
        isWeapon: ["kinetic", "energy", "power"].includes(slotName),
        isHolofoil: false,
        isFeatured: false,
        icon: "/icon.jpg",
        watermark: "/wm.png",
        isCrafted: false,
        isEnhanced: false,
        isMasterwork: true,
        hasDeepsightResonance: false,
        classType: 1,
        location: 1,
        state: 4,
        itemType: slotName,
        isEquipped: true,
      } as JoinedItemDefinition,
    ])
  );

describe("buildProgressionHints power & collections rules", () => {
  it("shows 300 reward-floor Collections catch-up when any slot is below 300", () => {
    const result = buildProgressionHints({
      isAccountCard: false,
      className: "warlock",
      characterOverallPower: 343,
      characterAveragePower: 343.75,
      accountOverallPower: 409,
      displayAccountWidePower: true,
      targetTier: 5,
      itemsBySlot: makeSlotMap({ classItem: 10 }, { chest: 0, classItem: 0 }),
    });
    expect(result.collectionsCatchUp).toEqual({
      laggingSlots: ["Warlock Bond"],
      minPower: 10,
    });
    expect(result.powerHint?.title).toContain("409✧ Account Power");
    expect(result.qualityHints[0]?.title).toContain(
      "Chest Armor (Legacy) & Warlock Bond (Legacy)"
    );
  });

  it("renders a 300 floor hint when even below 300 instead of omitting hints", () => {
    const result = buildProgressionHints({
      isAccountCard: false,
      className: "hunter",
      characterOverallPower: 250,
      characterAveragePower: 250,
      accountOverallPower: 250,
      displayAccountWidePower: true,
      targetTier: 5,
      itemsBySlot: makeSlotMap(
        Object.fromEntries(ORDERED_ITEM_SLOTS.map((s) => [s, 250]))
      ),
    });
    expect(result.powerHint?.title).toContain("300✧");
    expect(result.collectionsCatchUp?.minPower).toBe(250);
  });
});

describe("buildProgressionHints gear quality & cap rules", () => {
  it("deduplicates weapon quality hints onto the Account card when enabled, and falls back when off", () => {
    const bestTierBySlot = {
      power: {
        itemInstanceId: "vault-t5-lfr",
        name: "Mistral Lift",
        power: 398,
        gearTier: 5,
        location: 2,
        isEquipped: false,
        isMasterwork: true,
        isExotic: false,
        isHolofoil: true,
      },
    };
    const items = makeSlotMap(
      { power: 404, chest: 410 },
      { power: 3, chest: 5 }
    );

    const accountRes = buildProgressionHints({
      isAccountCard: true,
      characterOverallPower: 409,
      characterAveragePower: 409,
      accountOverallPower: 409,
      displayAccountWidePower: true,
      targetTier: 5,
      itemsBySlot: items,
      bestTierBySlot,
    });
    expect(accountRes.qualityHints[0]?.kind).toBe("infuse");
    expect(accountRes.qualityHints[0]?.title).toContain(
      "Infuse Power Weapon (404✧) into Vault T5 Mistral Lift"
    );

    const hunterDeduped = buildProgressionHints({
      isAccountCard: false,
      className: "hunter",
      characterOverallPower: 409,
      characterAveragePower: 409,
      accountOverallPower: 409,
      displayAccountWidePower: true,
      targetTier: 5,
      itemsBySlot: items,
      bestTierBySlot,
    });
    expect(hunterDeduped.qualityHints).toHaveLength(0);

    const hunterSelfContained = buildProgressionHints({
      isAccountCard: false,
      className: "hunter",
      characterOverallPower: 409,
      characterAveragePower: 409,
      accountOverallPower: 409,
      displayAccountWidePower: false,
      targetTier: 5,
      itemsBySlot: items,
      bestTierBySlot,
    });
    expect(hunterSelfContained.qualityHints[0]?.shared).toBe(true);
  });

  it("defers power hint at 550 cap while keeping Gear Quality hints active", () => {
    const all550 = Object.fromEntries(ORDERED_ITEM_SLOTS.map((s) => [s, 550]));
    const result = buildProgressionHints({
      isAccountCard: false,
      className: "titan",
      characterOverallPower: 550,
      characterAveragePower: 550,
      accountOverallPower: 550,
      displayAccountWidePower: true,
      targetTier: 5,
      itemsBySlot: makeSlotMap(all550, { legs: 3 }),
    });
    expect(result.powerHint).toBeUndefined();
    expect(result.qualityHints[0]?.title).toContain("Leg Armor (T3)");
  });
});

describe("buildProgressionHints Update 9.7.0 wording", () => {
  it("uses A grade or higher consistently in 300-549 headlines across Account and Class cards", () => {
    const slots350 = Object.fromEntries(
      ORDERED_ITEM_SLOTS.map((s) => [s, 350])
    );
    const slots450 = Object.fromEntries(
      ORDERED_ITEM_SLOTS.map((s) => [s, 450])
    );

    const acct350 = buildProgressionHints({
      isAccountCard: true,
      characterOverallPower: 350,
      characterAveragePower: 350,
      accountOverallPower: 350,
      displayAccountWidePower: true,
      targetTier: 5,
      itemsBySlot: makeSlotMap(slots350),
    });
    const class450 = buildProgressionHints({
      isAccountCard: false,
      className: "titan",
      characterOverallPower: 450,
      characterAveragePower: 450,
      accountOverallPower: 450,
      displayAccountWidePower: true,
      targetTier: 5,
      itemsBySlot: makeSlotMap(slots450),
    });

    expect(acct350.powerHint?.title).toContain("A grade or higher");
    expect(acct350.powerHint?.title).not.toContain("A+ grade");
    expect(class450.powerHint?.title).toContain("A grade or higher");
    expect(class450.powerHint?.title).not.toContain("A+ grade");
  });
});
