import { ITEM_POWER_REWARD_FLOOR, TargetGearTier } from "../../constants";
import { JoinedItemDefinition } from "../items/joined-item";

import { BestTierCandidate } from "./processors/progression";

export type SlotBadgeKind = "lag" | "infuse" | "upgd" | "ok";

export type SlotBadge = {
  text: string;
  kind: SlotBadgeKind;
};

export type SlotProgressionSummary = {
  powerDelta: number;
  bestOwnedTier: number;
  tierGap: number;
  infusionReady: boolean;
  needsInvestment?: string;
  badge: SlotBadge;
};

export const getInvestmentLabel = (item: {
  isMasterwork: boolean;
  power?: number;
  gearTier: number;
  armorEnergyCapacity?: number;
  maxArmorEnergy?: number;
}): string | undefined => {
  if (
    item.armorEnergyCapacity !== undefined &&
    item.maxArmorEnergy !== undefined &&
    item.armorEnergyCapacity < item.maxArmorEnergy
  ) {
    return `Energy ${item.armorEnergyCapacity}/${item.maxArmorEnergy}`;
  }
  const worthyOfMasterwork =
    (item.power ?? 0) >= ITEM_POWER_REWARD_FLOOR || item.gearTier >= 3;
  if (!item.isMasterwork && worthyOfMasterwork) {
    return "Masterwork";
  }
  return undefined;
};

const formatTierTag = (gearTier: number): string =>
  gearTier > 0 ? `T${gearTier}` : "Legacy";

const selectSlotBadge = ({
  power,
  gearTier,
  isExotic,
  powerDelta,
  tierGap,
  infusionReady,
  bestTierItem,
  needsInvestment,
}: {
  power: number;
  gearTier: number;
  isExotic: boolean;
  powerDelta: number;
  tierGap: number;
  infusionReady: boolean;
  bestTierItem?: BestTierCandidate;
  needsInvestment?: string;
}): SlotBadge => {
  if (power < ITEM_POWER_REWARD_FLOOR) {
    return { text: `Replace ${power}✧`, kind: "lag" };
  }
  if (infusionReady && bestTierItem) {
    return { text: `Infuse T${bestTierItem.gearTier}`, kind: "infuse" };
  }
  if (powerDelta < 0) {
    const text =
      tierGap > 0
        ? `${powerDelta}✧ · ${formatTierTag(gearTier)}`
        : `${powerDelta}✧`;
    return { text, kind: "lag" };
  }
  if (tierGap > 0) {
    return { text: formatTierTag(gearTier), kind: "lag" };
  }
  if (needsInvestment) {
    return { text: needsInvestment, kind: "upgd" };
  }
  const okText = isExotic ? "Exo" : gearTier > 0 ? `T${gearTier}` : "OK";
  return { text: okText, kind: "ok" };
};

export const classifySlotProgression = ({
  item,
  bestTierItem,
  overallPower,
  targetTier,
}: {
  item: JoinedItemDefinition;
  bestTierItem?: BestTierCandidate;
  overallPower: number;
  targetTier: TargetGearTier;
}): SlotProgressionSummary => {
  const power = item.power ?? 0;
  const powerDelta = power - overallPower;
  const bestOwnedTier = bestTierItem
    ? Math.max(item.gearTier, bestTierItem.gearTier)
    : item.gearTier;
  const tierGap = item.isExotic ? 0 : Math.max(0, targetTier - bestOwnedTier);
  const infusionReady = Boolean(
    !item.isExotic &&
      bestTierItem &&
      bestTierItem.gearTier > item.gearTier &&
      bestTierItem.power < power &&
      bestTierItem.itemInstanceId !== item.itemInstanceId
  );
  const needsInvestment = getInvestmentLabel(item);

  const badge = selectSlotBadge({
    power,
    gearTier: item.gearTier,
    isExotic: item.isExotic,
    powerDelta,
    tierGap,
    infusionReady,
    bestTierItem,
    needsInvestment,
  });

  return {
    powerDelta,
    bestOwnedTier,
    tierGap,
    infusionReady,
    needsInvestment,
    badge,
  };
};
