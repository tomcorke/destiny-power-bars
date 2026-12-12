import groupBy from "lodash/groupBy";
import mapValues from "lodash/mapValues";

import { ACCOUNT_WIDE_CHARACTER_ID } from "../../../constants";
import {
  hasPower,
  hasSlotName,
  isItemEquippableByCharacter,
} from "../../items/filtering";
import { JoinedItemDefinition, mapJoinedItems } from "../../items/joined-item";

import { createCharacterDataProcessor } from "./helpers";

export type BestTierCandidate = {
  itemInstanceId: string;
  name: string;
  power: number;
  gearTier: number;
  location: number;
  isEquipped: boolean;
  isMasterwork: boolean;
  isExotic: boolean;
  isHolofoil: boolean;
};

const compareTierCandidates = (
  a: JoinedItemDefinition,
  b: JoinedItemDefinition
) => {
  if (a.gearTier !== b.gearTier) {
    return b.gearTier - a.gearTier;
  }
  const powerDiff = (b.power ?? 0) - (a.power ?? 0);
  if (powerDiff !== 0) {
    return powerDiff;
  }
  if (a.isMasterwork !== b.isMasterwork) {
    return a.isMasterwork ? -1 : 1;
  }
  if (a.isEquipped !== b.isEquipped) {
    return a.isEquipped ? -1 : 1;
  }
  return 0;
};

const toCandidate = (item: JoinedItemDefinition): BestTierCandidate => ({
  itemInstanceId: item.itemInstanceId,
  name: item.name,
  power: item.power ?? 0,
  gearTier: item.gearTier,
  location: item.location,
  isEquipped: Boolean(item.isEquipped),
  isMasterwork: item.isMasterwork,
  isExotic: item.isExotic,
  isHolofoil: item.isHolofoil,
});

export default createCharacterDataProcessor((context) => {
  const {
    allCharacterItems,
    manifest,
    itemInstances,
    itemSockets,
    itemPlugObjectives,
  } = context;

  const tieredItems = mapJoinedItems(allCharacterItems, manifest, {
    itemInstances,
    itemSockets,
    itemPlugObjectives,
  })
    .filter(hasSlotName)
    .filter(hasPower)
    .filter((item) => item.gearTier > 0)
    .filter((item) => {
      if (context.characterId === ACCOUNT_WIDE_CHARACTER_ID) {
        return true;
      }
      return (
        "character" in context &&
        isItemEquippableByCharacter(item, context.character)
      );
    });

  const bySlot = groupBy(tieredItems, (i) => i.slotName);
  const bestTierBySlot: Record<string, BestTierCandidate | undefined> =
    mapValues(bySlot, (slotItems) => {
      const sorted = [...slotItems].sort(compareTierCandidates);
      const best = sorted[0];
      return best ? toCandidate(best) : undefined;
    });

  return {
    progression: {
      bestTierBySlot,
    },
  };
});
