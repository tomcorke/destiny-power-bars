import { POWER_SYMBOL, TargetGearTier } from "../../constants";
import { JoinedItemDefinition } from "../items/joined-item";

import { BestTierCandidate } from "./processors/progression";
import { SlotProgressionSummary } from "./slot-progression";

export type ProgressionHintKind = "power" | "infuse" | "tier" | "upgrade";

export type ProgressionHint = {
  id: string;
  kind: ProgressionHintKind;
  title: string;
  details: string[];
  shared?: boolean;
};

export type AnalyzedSlot = {
  slotName: string;
  label: string;
  isWeapon: boolean;
  item: JoinedItemDefinition;
  power: number;
  bestTierItem?: BestTierCandidate;
  summary: SlotProgressionSummary;
};

const getLocationLabel = (location?: number): string => {
  if (location === 2) {
    return "Vault";
  }
  if (location === 4) {
    return "Postmaster";
  }
  return "Inventory";
};

export const buildQualityHints = ({
  scoped,
  targetTier,
  isAccountCard,
}: {
  scoped: AnalyzedSlot[];
  targetTier: TargetGearTier;
  isAccountCard: boolean;
}): ProgressionHint[] => {
  const hints: ProgressionHint[] = [];
  const firstInfuse = scoped.find((s) => s.summary.infusionReady);
  if (firstInfuse?.bestTierItem) {
    const loc = getLocationLabel(firstInfuse.bestTierItem.location);
    hints.push({
      id: "quality-infuse",
      kind: "infuse",
      shared: !isAccountCard && firstInfuse.isWeapon,
      title: `Infuse ${firstInfuse.label} (${firstInfuse.power}${POWER_SYMBOL}) into ${loc} T${firstInfuse.bestTierItem.gearTier} ${firstInfuse.bestTierItem.name}.`,
      details: [
        `You own a Tier ${firstInfuse.bestTierItem.gearTier} ${firstInfuse.bestTierItem.name} (${firstInfuse.bestTierItem.power}${POWER_SYMBOL}) in your ${loc}; infuse your ${firstInfuse.item.name} (${firstInfuse.power}${POWER_SYMBOL}) into it to keep the Power and gain Tier headroom.`,
      ],
    });
  }

  const tierLag = scoped
    .filter((s) => s.summary.tierGap > 0)
    .sort((a, b) => a.item.gearTier - b.item.gearTier);
  const firstInvest = scoped.find(
    (s) => Boolean(s.summary.needsInvestment) && !s.summary.infusionReady
  );

  if (tierLag.length > 0) {
    const names = tierLag
      .slice(0, 2)
      .map(
        (s) =>
          `${s.label} (${s.item.gearTier > 0 ? `T${s.item.gearTier}` : "Legacy"})`
      )
      .join(" & ");
    hints.push({
      id: "quality-tier",
      kind: "tier",
      shared: !isAccountCard && tierLag.every((s) => s.isWeapon),
      title: `Focus Tier ${targetTier} drops for ${names}.`,
      details: [
        `Targeting Tier ${targetTier} pieces in lagging slots lifts base stat and perk headroom without changing Power.`,
      ],
    });
  } else if (firstInvest) {
    hints.push({
      id: "quality-upgrade",
      kind: "upgrade",
      shared: !isAccountCard && firstInvest.isWeapon,
      title: `Finish ${firstInvest.summary.needsInvestment} on ${firstInvest.label}.`,
      details: [
        `${firstInvest.item.name} already meets your Tier ${targetTier} target; completing ${firstInvest.summary.needsInvestment} finishes the slot.`,
      ],
    });
  }

  return hints.slice(0, 2);
};
