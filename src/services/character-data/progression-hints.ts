import {
  ITEM_POWER_MISC_CAP,
  ITEM_POWER_PINNACLE_CAP,
  ITEM_POWER_REWARD_FLOOR,
  ITEM_SLOT_GROUP_ARMOR,
  ITEM_SLOT_GROUP_WEAPONS,
  ORDERED_ITEM_SLOTS,
  POWER_SYMBOL,
  TargetGearTier,
} from "../../constants";
import { JoinedItemDefinition } from "../items/joined-item";

import {
  AnalyzedSlot,
  buildQualityHints,
  ProgressionHint,
  ProgressionHintKind,
} from "./gear-quality-hints";
import { BestTierCandidate } from "./processors/progression";
import { classifySlotProgression } from "./slot-progression";

export type { ProgressionHint, ProgressionHintKind };

export type CollectionsCatchUpHint = {
  laggingSlots: string[];
  minPower: number;
};

export type BuildProgressionHintsInput = {
  isAccountCard: boolean;
  className?: string;
  characterOverallPower: number;
  characterAveragePower: number;
  accountOverallPower: number;
  displayAccountWidePower: boolean;
  targetTier: TargetGearTier;
  itemsBySlot: Record<string, JoinedItemDefinition | undefined>;
  bestTierBySlot?: Record<string, BestTierCandidate | undefined>;
};

export type BuildProgressionHintsResult = {
  powerHint?: ProgressionHint;
  collectionsCatchUp?: CollectionsCatchUpHint;
  qualityHints: ProgressionHint[];
};

const WEAPON_SLOT_SET = new Set<string>(ITEM_SLOT_GROUP_WEAPONS);
const ARMOR_SLOT_SET = new Set<string>(ITEM_SLOT_GROUP_ARMOR);

const CLASS_ITEM_LABELS: Record<string, string> = {
  hunter: "Hunter Cloak",
  titan: "Titan Mark",
  warlock: "Warlock Bond",
};

const getSlotDisplayLabel = (slotName: string, className?: string): string => {
  const map: Record<string, string> = {
    kinetic: "Kinetic Weapon",
    energy: "Energy Weapon",
    power: "Power Weapon",
    head: "Helmet",
    gloves: "Gauntlets",
    chest: "Chest Armor",
    legs: "Leg Armor",
    classItem: (className && CLASS_ITEM_LABELS[className]) ?? "Class Item",
  };
  return map[slotName] ?? slotName;
};

const formatSlotPowerList = (slots: AnalyzedSlot[]): string =>
  slots
    .slice(0, 2)
    .map((s) => `${s.label} (${s.power}${POWER_SYMBOL})`)
    .join(" & ");

const buildAccountPowerHint = ({
  slots,
  accountOverallPower,
  toNext,
}: {
  slots: AnalyzedSlot[];
  accountOverallPower: number;
  toNext: number;
}): ProgressionHint | undefined => {
  if (accountOverallPower >= ITEM_POWER_PINNACLE_CAP) {
    return undefined;
  }
  const toNextDetail = `+${toNext}${POWER_SYMBOL} total item power reaches ${accountOverallPower + 1}${POWER_SYMBOL} Account Power.`;
  if (accountOverallPower < ITEM_POWER_REWARD_FLOOR) {
    return {
      id: "acct-power",
      kind: "power",
      title: `New drops & Collections pulls raise Account Power to ${ITEM_POWER_REWARD_FLOOR}${POWER_SYMBOL}.`,
      details: [
        `Every new gear drop and Collections pull starts at a ${ITEM_POWER_REWARD_FLOOR}${POWER_SYMBOL} minimum floor.`,
        toNextDetail,
      ],
    };
  }
  const lagging = slots
    .filter((s) => s.power < accountOverallPower)
    .sort((a, b) => a.power - b.power);
  const lagLead =
    lagging.length > 0
      ? `Catch up ${formatSlotPowerList(lagging)} or run`
      : "Run";
  const detail =
    accountOverallPower < ITEM_POWER_MISC_CAP
      ? `Director Ops at A grade or higher drop upgrades all the way to ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL}; miscellaneous rewards can also drop +1 up to ${ITEM_POWER_MISC_CAP}${POWER_SYMBOL}.`
      : `Director Ops at A grade or higher grant positive Power upgrades to the permanent ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL} cap (higher grades yield larger bonuses).`;
  return {
    id: "acct-power",
    kind: "power",
    title: `${lagLead} Director Ops (A grade or higher) toward ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL}.`,
    details: [detail, toNextDetail],
  };
};

const buildLaggingCharPowerHint = ({
  lagging,
  behindAccount,
  characterOverallPower,
  accountOverallPower,
  toNextDetail,
}: {
  lagging: AnalyzedSlot[];
  behindAccount: boolean;
  characterOverallPower: number;
  accountOverallPower: number;
  toNextDetail: string;
}): ProgressionHint => {
  const names = formatSlotPowerList(lagging);
  const title = behindAccount
    ? `Catch up ${names} toward ${accountOverallPower}${POWER_SYMBOL} Account Power.`
    : `Catch up ${names} to raise overall power toward ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL}.`;
  const body = behindAccount
    ? `Drops scale to ${accountOverallPower}${POWER_SYMBOL} Account Power: catch up lagging slots via Ops, misc/legacy drops, or Collections below ${ITEM_POWER_REWARD_FLOOR}${POWER_SYMBOL}. Raising Account Power requires drops above ${accountOverallPower}${POWER_SYMBOL}.`
    : `Replacing slots below ${characterOverallPower}${POWER_SYMBOL} raises your 8-slot average; Director Ops (A grade or higher) push toward ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL}.`;
  return {
    id: "char-power",
    kind: "power",
    title,
    details: [body, toNextDetail],
  };
};

const buildCharacterPowerHint = ({
  slots,
  characterOverallPower,
  accountOverallPower,
  displayAccountWidePower,
  toNext,
}: {
  slots: AnalyzedSlot[];
  characterOverallPower: number;
  accountOverallPower: number;
  displayAccountWidePower: boolean;
  toNext: number;
}): ProgressionHint | undefined => {
  const behindAccount =
    displayAccountWidePower && characterOverallPower < accountOverallPower;
  if (characterOverallPower >= ITEM_POWER_PINNACLE_CAP && !behindAccount) {
    return undefined;
  }
  const toNextDetail = `+${toNext}${POWER_SYMBOL} total item power reaches ${characterOverallPower + 1}${POWER_SYMBOL} on this character.`;
  const lagTarget = behindAccount ? accountOverallPower : characterOverallPower;
  const lagging = slots
    .filter((s) => s.power < lagTarget)
    .sort((a, b) => a.power - b.power);

  if (lagging.length > 0) {
    return buildLaggingCharPowerHint({
      lagging,
      behindAccount,
      characterOverallPower,
      accountOverallPower,
      toNextDetail,
    });
  }
  const effectivePower = displayAccountWidePower
    ? Math.max(characterOverallPower, accountOverallPower)
    : characterOverallPower;
  if (effectivePower < ITEM_POWER_REWARD_FLOOR) {
    return {
      id: "char-power",
      kind: "power",
      title: `New drops & Collections pulls raise power to ${ITEM_POWER_REWARD_FLOOR}${POWER_SYMBOL}.`,
      details: [
        `Any new reward drop or Collections pull starts at ${ITEM_POWER_REWARD_FLOOR}${POWER_SYMBOL}.`,
        toNextDetail,
      ],
    };
  }
  const title =
    effectivePower < ITEM_POWER_MISC_CAP
      ? `Run Director Ops (A grade or higher) to push past ${effectivePower}${POWER_SYMBOL} toward ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL}.`
      : `Earn A grade or higher Director Ops drops toward the ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL} cap.`;
  const detail =
    effectivePower < ITEM_POWER_MISC_CAP
      ? `Director Ops at A grade or higher drop positive upgrades to ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL}; miscellaneous rewards also drop +1 up to ${ITEM_POWER_MISC_CAP}${POWER_SYMBOL}.`
      : `Director Ops at A grade or higher grant upgrades up to the permanent ${ITEM_POWER_PINNACLE_CAP}${POWER_SYMBOL} cap (higher grades like A+ / S grant larger bonuses).`;
  return {
    id: "char-power",
    kind: "power",
    title,
    details: [detail, toNextDetail],
  };
};

const analyzeSlots = ({
  itemsBySlot,
  bestTierBySlot,
  characterOverallPower,
  targetTier,
  className,
}: {
  itemsBySlot: Record<string, JoinedItemDefinition | undefined>;
  bestTierBySlot?: Record<string, BestTierCandidate | undefined>;
  characterOverallPower: number;
  targetTier: TargetGearTier;
  className?: string;
}): AnalyzedSlot[] => {
  const result: AnalyzedSlot[] = [];
  for (const slotName of ORDERED_ITEM_SLOTS) {
    const item = itemsBySlot[slotName];
    if (!item) {
      continue;
    }
    const bestTierItem = bestTierBySlot?.[slotName];
    result.push({
      slotName,
      label: getSlotDisplayLabel(slotName, className),
      isWeapon: WEAPON_SLOT_SET.has(slotName),
      item,
      power: item.power ?? 0,
      bestTierItem,
      summary: classifySlotProgression({
        item,
        bestTierItem,
        overallPower: characterOverallPower,
        targetTier,
      }),
    });
  }
  return result;
};

export const buildProgressionHints = ({
  isAccountCard,
  className,
  characterOverallPower,
  characterAveragePower,
  accountOverallPower,
  displayAccountWidePower,
  targetTier,
  itemsBySlot,
  bestTierBySlot,
}: BuildProgressionHintsInput): BuildProgressionHintsResult => {
  const analyzedSlots = analyzeSlots({
    itemsBySlot,
    bestTierBySlot,
    characterOverallPower,
    targetTier,
    className: isAccountCard ? undefined : className,
  });

  const toNext = Math.ceil(
    (Math.floor(characterAveragePower) + 1 - characterAveragePower) * 8
  );
  const powerHint = isAccountCard
    ? buildAccountPowerHint({
        slots: analyzedSlots,
        accountOverallPower,
        toNext,
      })
    : buildCharacterPowerHint({
        slots: analyzedSlots,
        characterOverallPower,
        accountOverallPower,
        displayAccountWidePower,
        toNext,
      });

  const lowFloorSlots = !isAccountCard
    ? analyzedSlots.filter((s) => s.power < ITEM_POWER_REWARD_FLOOR)
    : [];
  const collectionsCatchUp =
    lowFloorSlots.length > 0
      ? {
          laggingSlots: lowFloorSlots.map((s) => s.label),
          minPower: Math.min(...lowFloorSlots.map((s) => s.power)),
        }
      : undefined;

  const scoped = isAccountCard
    ? analyzedSlots.filter((s) => s.isWeapon)
    : displayAccountWidePower
      ? analyzedSlots.filter((s) => ARMOR_SLOT_SET.has(s.slotName))
      : analyzedSlots;

  return {
    powerHint,
    collectionsCatchUp,
    qualityHints: buildQualityHints({ scoped, targetTier, isAccountCard }),
  };
};
