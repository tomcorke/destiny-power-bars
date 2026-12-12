// Join raw items with item instances, definitions from manifest, socket, and plug objective data

import {
  DestinyInventoryItemDefinition,
  DestinyItemComponent,
  DestinyItemInstanceComponent,
  DestinyItemPlugObjectivesComponent,
  DestinyItemSocketsComponent,
} from "bungie-api-ts/destiny2";

import {
  ITEM_BUCKET_SLOTS,
  ITEM_TIER_TYPE_EXOTIC,
  ITEM_TYPE_WEAPON,
  LOST_ITEMS_BUCKET,
} from "../../constants";
import { ManifestData } from "../bungie-api";

import {
  getItemCraftedOrEnhancedState,
  ITEM_CRAFTED_OR_ENHANCED_STATE,
  itemHasDeepsightResonance,
} from "./crafting";
import { nonNullable } from "./filtering";
import { itemIsMasterwork } from "./masterwork";

type ExtendedItemInstance = DestinyItemInstanceComponent & {
  gearTier?: number;
  energy?: { energyCapacity?: number };
};

type ExtendedItemDefinition = DestinyInventoryItemDefinition & {
  isHolofoil?: boolean;
  isFeaturedItem?: boolean;
  iconWatermarkFeatured?: string;
  displayProperties: DestinyInventoryItemDefinition["displayProperties"] & {
    iconHash?: number;
  };
};

const resolveItemVisuals = ({
  rawItem,
  itemDefinition,
  manifest,
  isFeatured,
}: {
  rawItem: DestinyItemComponent;
  itemDefinition: ExtendedItemDefinition;
  manifest: ManifestData;
  isFeatured: boolean;
}) => {
  const overrideStyleItemDefinition =
    rawItem.overrideStyleItemHash &&
    manifest.DestinyInventoryItemDefinition[rawItem.overrideStyleItemHash];
  const icon = overrideStyleItemDefinition
    ? overrideStyleItemDefinition.displayProperties.icon
    : itemDefinition.displayProperties.icon;
  const iconHash = itemDefinition.displayProperties.iconHash;
  const iconDef = iconHash
    ? manifest.DestinyIconDefinition?.[iconHash]
    : undefined;
  const watermark =
    (isFeatured && itemDefinition.iconWatermarkFeatured) ||
    itemDefinition.quality?.displayVersionWatermarkIcons?.[0] ||
    itemDefinition.iconWatermark ||
    iconDef?.secondaryBackground ||
    undefined;
  return { icon, watermark };
};

const resolveArmorEnergy = (
  itemInstance: ExtendedItemInstance,
  gearTier: number
) => {
  const armorEnergyCapacity = itemInstance.energy?.energyCapacity;
  const maxArmorEnergy =
    armorEnergyCapacity !== undefined ? (gearTier >= 5 ? 11 : 10) : undefined;
  return { armorEnergyCapacity, maxArmorEnergy };
};

const resolveLocationAndType = (
  rawItem: DestinyItemComponent,
  itemDefinition: ExtendedItemDefinition,
  manifest: ManifestData
) => {
  const location =
    rawItem.bucketHash === LOST_ITEMS_BUCKET ? 4 : rawItem.location;
  const itemCategories = itemDefinition.itemCategoryHashes
    ?.map((hash: number) => manifest.DestinyItemCategoryDefinition[hash])
    .filter(nonNullable);
  const itemType =
    (itemCategories?.[0]?.parentCategoryHashes?.[0] === 1 &&
      itemCategories?.[0]?.displayProperties.name) ||
    itemDefinition.itemTypeDisplayName;
  return { location, itemType };
};

export const joinItemData = (
  rawItem: DestinyItemComponent & { characterId?: string },
  manifest: ManifestData,
  {
    itemInstance,
    itemSockets,
    itemPlugObjectives,
  }: {
    itemInstance: ExtendedItemInstance;
    itemSockets?: DestinyItemSocketsComponent;
    itemPlugObjectives?: DestinyItemPlugObjectivesComponent;
  }
) => {
  const itemDefinition = manifest.DestinyInventoryItemDefinition[
    rawItem.itemHash
  ] as ExtendedItemDefinition | undefined;
  if (!itemDefinition) {
    throw new Error(
      `No item definition found for item hash ${rawItem.itemHash}`
    );
  }
  const itemInstanceId = rawItem.itemInstanceId;
  if (!itemInstanceId) {
    throw Error("No item instance ID found");
  }

  const gearTier = itemInstance.gearTier ?? 0;
  const isFeatured = Boolean(itemDefinition.isFeaturedItem);
  const { icon, watermark } = resolveItemVisuals({
    rawItem,
    itemDefinition,
    manifest,
    isFeatured,
  });
  const craftedOrEnhanced = getItemCraftedOrEnhancedState(
    manifest,
    itemDefinition,
    itemSockets
  );
  const { armorEnergyCapacity, maxArmorEnergy } = resolveArmorEnergy(
    itemInstance,
    gearTier
  );
  const { location, itemType } = resolveLocationAndType(
    rawItem,
    itemDefinition,
    manifest
  );

  return {
    itemInstanceId,
    slotName:
      itemDefinition.inventory &&
      ITEM_BUCKET_SLOTS[itemDefinition.inventory.bucketTypeHash],
    name: itemDefinition.displayProperties.name,
    power:
      itemInstance.primaryStat?.value ||
      (itemDefinition.redacted
        ? itemInstance.itemLevel * 10 + itemInstance.quality
        : undefined),
    gearTier,
    isExotic: itemDefinition.inventory?.tierType === ITEM_TIER_TYPE_EXOTIC,
    isWeapon: itemDefinition.itemType === ITEM_TYPE_WEAPON,
    isHolofoil: Boolean(itemDefinition.isHolofoil),
    isFeatured,
    armorEnergyCapacity,
    maxArmorEnergy,
    icon,
    watermark,
    isCrafted: craftedOrEnhanced === ITEM_CRAFTED_OR_ENHANCED_STATE.CRAFTED,
    isEnhanced: craftedOrEnhanced === ITEM_CRAFTED_OR_ENHANCED_STATE.ENHANCED,
    isMasterwork: itemIsMasterwork(
      manifest,
      rawItem,
      itemDefinition,
      itemSockets
    ),
    hasDeepsightResonance: itemHasDeepsightResonance(
      manifest,
      itemSockets,
      itemPlugObjectives
    ),
    classType: itemDefinition.classType,
    redacted: itemDefinition.redacted,
    canEquip: itemInstance.canEquip,
    cannotEquipReason: itemInstance.cannotEquipReason,
    location,
    equipLabel: itemDefinition.equippingBlock?.uniqueLabel,
    state: rawItem.state,
    itemType,
    isEquipped: itemInstance.isEquipped,
    characterId: rawItem.characterId,
  };
};

export type JoinedItemDefinition = ReturnType<typeof joinItemData>;

export const mapJoinedItems = (
  items: DestinyItemComponent[],
  manifest: ManifestData,
  {
    itemInstances,
    itemSockets,
    itemPlugObjectives,
  }: {
    itemInstances: Record<string, DestinyItemInstanceComponent>;
    itemSockets: Record<string, DestinyItemSocketsComponent>;
    itemPlugObjectives: Record<string, DestinyItemPlugObjectivesComponent>;
  }
) => {
  return items
    .map((item) => {
      if (!item.itemInstanceId) {
        return undefined;
      }
      const itemInstance = itemInstances[item.itemInstanceId];
      const thisItemSockets = itemSockets[item.itemInstanceId];
      const thisItemPlugObjectives = itemPlugObjectives[item.itemInstanceId];

      if (!itemInstance) {
        return undefined;
      }

      return joinItemData(item, manifest, {
        itemInstance,
        itemSockets: thisItemSockets,
        itemPlugObjectives: thisItemPlugObjectives,
      });
    })
    .filter(nonNullable);
};
