import { describe, expect, it } from "vitest";

import {
  ITEM_SLOT_BUCKETS,
  ITEM_TIER_TYPE_EXOTIC,
  ITEM_TYPE_ARMOR,
  ITEM_TYPE_WEAPON,
} from "../../constants";
import { ManifestData } from "../bungie-api";

import { joinItemData } from "./joined-item";

const TEST_MANIFEST = {
  DestinyInventoryItemDefinition: {
    1: {
      displayProperties: {
        name: "Techsec Plate",
        icon: "/plate.jpg",
        iconHash: 77,
      },
      inventory: {
        bucketTypeHash: ITEM_SLOT_BUCKETS.chest,
        tierType: 5,
      },
      itemType: ITEM_TYPE_ARMOR,
      itemTypeDisplayName: "Chest Armor",
      classType: 0,
      isFeaturedItem: false,
    },
    2: {
      displayProperties: { name: "Mistral Lift", icon: "/lfr.jpg" },
      inventory: {
        bucketTypeHash: ITEM_SLOT_BUCKETS.power,
        tierType: 5,
      },
      itemType: ITEM_TYPE_WEAPON,
      itemTypeDisplayName: "Linear Fusion Rifle",
      iconWatermark: "/wm-base.png",
      iconWatermarkFeatured: "/wm-featured.png",
      isHolofoil: true,
      isFeaturedItem: true,
      classType: 3,
    },
    3: {
      displayProperties: {
        name: "Celestial Nighthawk",
        icon: "/helm.jpg",
      },
      inventory: {
        bucketTypeHash: ITEM_SLOT_BUCKETS.head,
        tierType: ITEM_TIER_TYPE_EXOTIC,
      },
      itemType: ITEM_TYPE_ARMOR,
      itemTypeDisplayName: "Helmet",
      iconWatermark: "/exo.png",
      classType: 1,
    },
  },
  DestinyIconDefinition: {
    77: { secondaryBackground: "/wm-from-icon-def.png" },
  },
  DestinyItemCategoryDefinition: {},
} as unknown as ManifestData;

describe("joinItemData progression metadata", () => {
  it("extracts tier, armor energy cap (11 at T5, 10 below T5), and iconHash watermark", () => {
    const t5Chest = joinItemData(
      {
        itemHash: 1,
        itemInstanceId: "a",
        bucketHash: 14239492,
        location: 1,
      } as never,
      TEST_MANIFEST,
      {
        itemInstance: {
          primaryStat: { value: 410 },
          gearTier: 5,
          energy: { energyCapacity: 9 },
        } as never,
      }
    );
    expect(t5Chest.gearTier).toBe(5);
    expect(t5Chest.armorEnergyCapacity).toBe(9);
    expect(t5Chest.maxArmorEnergy).toBe(11);
    expect(t5Chest.watermark).toBe("/wm-from-icon-def.png");
    expect(t5Chest.isWeapon).toBe(false);
    expect(t5Chest.isExotic).toBe(false);

    const t4Chest = joinItemData(
      {
        itemHash: 1,
        itemInstanceId: "b",
        bucketHash: 14239492,
        location: 1,
      } as never,
      TEST_MANIFEST,
      {
        itemInstance: {
          primaryStat: { value: 404 },
          gearTier: 4,
          energy: { energyCapacity: 8 },
        } as never,
      }
    );
    expect(t4Chest.maxArmorEnergy).toBe(10);
  });

  it("flags holofoil, featured watermark preference, and exotic rarity", () => {
    const holo = joinItemData(
      {
        itemHash: 2,
        itemInstanceId: "c",
        bucketHash: ITEM_SLOT_BUCKETS.power,
        location: 2,
      } as never,
      TEST_MANIFEST,
      { itemInstance: { primaryStat: { value: 398 }, gearTier: 5 } as never }
    );
    expect(holo.isWeapon).toBe(true);
    expect(holo.isHolofoil).toBe(true);
    expect(holo.isFeatured).toBe(true);
    expect(holo.watermark).toBe("/wm-featured.png");

    const exo = joinItemData(
      {
        itemHash: 3,
        itemInstanceId: "d",
        bucketHash: ITEM_SLOT_BUCKETS.head,
        location: 1,
      } as never,
      TEST_MANIFEST,
      { itemInstance: { primaryStat: { value: 409 } } as never }
    );
    expect(exo.isExotic).toBe(true);
    expect(exo.gearTier).toBe(0);
  });
});
