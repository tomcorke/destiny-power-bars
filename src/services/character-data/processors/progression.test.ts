import { describe, expect, it } from "vitest";

import { CharacterProcessorContext } from "..";
import {
  ACCOUNT_WIDE_CHARACTER_ID,
  ITEM_SLOT_BUCKETS,
} from "../../../constants";

import progression from "./progression";

const ITEMS = [
  {
    itemHash: 1,
    itemInstanceId: "chest-t0-high",
    bucketHash: ITEM_SLOT_BUCKETS.chest,
    location: 1,
    state: 4,
  },
  {
    itemHash: 2,
    itemInstanceId: "chest-t5-vault",
    bucketHash: ITEM_SLOT_BUCKETS.chest,
    location: 2,
    state: 4,
  },
  {
    itemHash: 2,
    itemInstanceId: "chest-t5-higher",
    bucketHash: ITEM_SLOT_BUCKETS.chest,
    location: 2,
    state: 0,
  },
  {
    itemHash: 3,
    itemInstanceId: "titan-t5-chest",
    bucketHash: ITEM_SLOT_BUCKETS.chest,
    location: 1,
    state: 4,
  },
  {
    itemHash: 4,
    itemInstanceId: "pwr-t5-eq",
    bucketHash: ITEM_SLOT_BUCKETS.power,
    location: 1,
    state: 4,
  },
  {
    itemHash: 4,
    itemInstanceId: "pwr-t5-vault",
    bucketHash: ITEM_SLOT_BUCKETS.power,
    location: 2,
    state: 4,
  },
];

const MANIFEST = {
  DestinyInventoryItemDefinition: {
    1: {
      displayProperties: { name: "Legacy Vest", icon: "/1.jpg" },
      inventory: { bucketTypeHash: ITEM_SLOT_BUCKETS.chest },
      classType: 1,
    },
    2: {
      displayProperties: { name: "Techsec Vest", icon: "/2.jpg" },
      inventory: { bucketTypeHash: ITEM_SLOT_BUCKETS.chest },
      classType: 1,
    },
    3: {
      displayProperties: { name: "Titan Plate", icon: "/3.jpg" },
      inventory: { bucketTypeHash: ITEM_SLOT_BUCKETS.chest },
      classType: 0,
    },
    4: {
      displayProperties: { name: "Mistral Lift", icon: "/4.jpg" },
      inventory: { bucketTypeHash: ITEM_SLOT_BUCKETS.power },
      classType: 3,
      isHolofoil: true,
    },
  },
  DestinyItemCategoryDefinition: {},
};

const ITEM_INSTANCES = {
  "chest-t0-high": { primaryStat: { value: 410 }, canEquip: true },
  "chest-t5-vault": {
    primaryStat: { value: 392 },
    gearTier: 5,
    canEquip: true,
  },
  "chest-t5-higher": {
    primaryStat: { value: 400 },
    gearTier: 5,
    canEquip: true,
  },
  "titan-t5-chest": {
    primaryStat: { value: 415 },
    gearTier: 5,
    canEquip: false,
  },
  "pwr-t5-eq": {
    primaryStat: { value: 404 },
    gearTier: 5,
    isEquipped: true,
    canEquip: true,
  },
  "pwr-t5-vault": {
    primaryStat: { value: 404 },
    gearTier: 5,
    isEquipped: false,
    canEquip: true,
  },
};

const buildContext = ({
  characterId = "char-hunter",
  classType = 1,
}: {
  characterId?: string;
  classType?: number;
} = {}) =>
  ({
    allCharacterItems: ITEMS,
    manifest: MANIFEST,
    itemInstances: ITEM_INSTANCES,
    itemSockets: {},
    itemPlugObjectives: {},
    characterId,
    character: { characterId, classType },
  }) as unknown as CharacterProcessorContext;

describe("progression processor", () => {
  it("picks highest tier per slot, tie-breaking by power then equipped, filtering by class", () => {
    const { data } = progression(buildContext());
    expect(data.progression.bestTierBySlot.chest).toEqual({
      itemInstanceId: "chest-t5-higher",
      name: "Techsec Vest",
      power: 400,
      gearTier: 5,
      location: 2,
      isEquipped: false,
      isMasterwork: false,
      isExotic: false,
      isHolofoil: false,
    });
    expect(data.progression.bestTierBySlot.power?.itemInstanceId).toBe(
      "pwr-t5-eq"
    );
    expect(data.progression.bestTierBySlot.power?.isHolofoil).toBe(true);
  });

  it("includes cross-class armor on the account-wide card", () => {
    const { data } = progression(
      buildContext({ characterId: ACCOUNT_WIDE_CHARACTER_ID })
    );
    expect(data.progression.bestTierBySlot.chest?.itemInstanceId).toBe(
      "titan-t5-chest"
    );
  });
});
