import { describe, expect, it } from "vitest";

import { JoinedItemDefinition } from "../items/joined-item";

import {
  classifySlotProgression,
  getInvestmentLabel,
} from "./slot-progression";

const makeItem = (
  overrides: Partial<JoinedItemDefinition> = {}
): JoinedItemDefinition =>
  ({
    itemInstanceId: "item-1",
    slotName: "chest",
    name: "Techsec Vest",
    power: 410,
    gearTier: 5,
    isExotic: false,
    isWeapon: false,
    isHolofoil: false,
    isFeatured: false,
    icon: "/vest.jpg",
    watermark: "/wm.png",
    isCrafted: false,
    isEnhanced: false,
    isMasterwork: true,
    hasDeepsightResonance: false,
    classType: 1,
    location: 1,
    state: 4,
    itemType: "Chest Armor",
    isEquipped: true,
    ...overrides,
  }) as JoinedItemDefinition;

describe("getInvestmentLabel", () => {
  it("flags incomplete armor energy using the Tier 5 11-energy cap", () => {
    expect(
      getInvestmentLabel({
        isMasterwork: false,
        power: 410,
        gearTier: 5,
        armorEnergyCapacity: 10,
        maxArmorEnergy: 11,
      })
    ).toBe("Energy 10/11");
  });

  it("flags un-masterworked weapons at or above reward floor or Tier 3+", () => {
    expect(
      getInvestmentLabel({
        isMasterwork: false,
        power: 408,
        gearTier: 4,
      })
    ).toBe("Masterwork");
  });
});

describe("classifySlotProgression", () => {
  it("flags items below the 300 floor with a Replace badge", () => {
    const result = classifySlotProgression({
      item: makeItem({ power: 10, gearTier: 0, isMasterwork: false }),
      overallPower: 343,
      targetTier: 5,
    });
    expect(result.badge).toEqual({ text: "Replace 10✧", kind: "lag" });
  });

  it("flags Vault higher-tier Legendary pieces as Infuse without triggering on Exotics", () => {
    const vestResult = classifySlotProgression({
      item: makeItem({ gearTier: 0 }),
      bestTierItem: {
        itemInstanceId: "vault-t5",
        name: "Techsec Vest",
        power: 392,
        gearTier: 5,
        location: 2,
        isEquipped: false,
        isMasterwork: true,
        isExotic: false,
        isHolofoil: false,
      },
      overallPower: 406,
      targetTier: 5,
    });
    expect(vestResult.infusionReady).toBe(true);
    expect(vestResult.badge).toEqual({ text: "Infuse T5", kind: "infuse" });

    const exoticResult = classifySlotProgression({
      item: makeItem({ isExotic: true, gearTier: 0 }),
      bestTierItem: {
        itemInstanceId: "vault-t5",
        name: "Techsec Helm",
        power: 405,
        gearTier: 5,
        location: 2,
        isEquipped: false,
        isMasterwork: true,
        isExotic: false,
        isHolofoil: false,
      },
      overallPower: 406,
      targetTier: 5,
    });
    expect(exoticResult.infusionReady).toBe(false);
    expect(exoticResult.badge).toEqual({ text: "Exo", kind: "ok" });
  });

  it("does not recommend infusion when higher-tier alternative has equal or higher power", () => {
    const result = classifySlotProgression({
      item: makeItem({ power: 410, gearTier: 3 }),
      bestTierItem: {
        itemInstanceId: "vault-t5-equal",
        name: "Techsec Vest",
        power: 410,
        gearTier: 5,
        location: 2,
        isEquipped: false,
        isMasterwork: true,
        isExotic: false,
        isHolofoil: false,
      },
      overallPower: 410,
      targetTier: 5,
    });
    expect(result.infusionReady).toBe(false);
    expect(result.badge).toEqual({ text: "T3", kind: "ok" });
  });

  it("combines power lag with tier deficit when both lag behind target", () => {
    const result = classifySlotProgression({
      item: makeItem({ power: 398, gearTier: 3 }),
      overallPower: 406,
      targetTier: 5,
    });
    expect(result.powerDelta).toBe(-8);
    expect(result.tierGap).toBe(2);
    expect(result.badge).toEqual({ text: "-8✧ · T3", kind: "lag" });
  });

  it("shows investment badge when power and tier meet target", () => {
    const result = classifySlotProgression({
      item: makeItem({
        power: 408,
        gearTier: 5,
        isMasterwork: false,
      }),
      overallPower: 406,
      targetTier: 5,
    });
    expect(result.badge).toEqual({ text: "Masterwork", kind: "upgd" });
  });
});
