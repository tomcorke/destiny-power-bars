import { createGlobalDataProcessor } from "./helpers";

export interface DestinyInventoryItemConstantsDefinition {
  gearTierOverlayImagePaths?: string[];
  watermarkDropShadowPath?: string;
  masterworkOverlayPath?: string;
  masterworkExoticOverlayPath?: string;
  craftedBackgroundPath?: string;
  craftedOverlayPath?: string;
  enhancedItemOverlayPath?: string;
  featuredItemFlagPath?: string;
  holofoilBackgroundOverlayPath?: string;
  holofoil900BackgroundOverlayPath?: string;
}

export interface DestinyIconDefinition {
  foreground?: string;
  background?: string;
  secondaryBackground?: string;
}

export type ItemOverlayConstants = {
  watermarkDropShadowPath: string;
  masterworkOverlayPath: string;
  masterworkExoticOverlayPath: string;
  craftedBackgroundPath: string;
  craftedOverlayPath: string;
  enhancedItemOverlayPath: string;
  featuredItemFlagPath: string;
  holofoilBackgroundOverlayPath: string;
  holofoil900BackgroundOverlayPath: string;
};

export const DEFAULT_ITEM_OVERLAY_CONSTANTS: ItemOverlayConstants = {
  watermarkDropShadowPath: "/img/destiny_content/items/watermark-layer.png",
  masterworkOverlayPath: "/img/destiny_content/items/masterwork-overlay.png",
  masterworkExoticOverlayPath:
    "/img/destiny_content/items/masterwork-overlay-exotic.png",
  craftedBackgroundPath:
    "/img/destiny_content/items/crafted-icon-background.png",
  craftedOverlayPath: "/img/destiny_content/items/crafted-icon-overlay.png",
  enhancedItemOverlayPath:
    "/img/destiny_content/items/enhanced-item-overlay.png",
  featuredItemFlagPath: "/img/destiny_content/items/featured-flag.png",
  holofoilBackgroundOverlayPath:
    "/img/destiny_content/items/holofoil-overlay-layer.png",
  holofoil900BackgroundOverlayPath:
    "/img/destiny_content/items/holofoil-overlay-layer-900.png",
};

const OVERLAY_KEYS = Object.keys(
  DEFAULT_ITEM_OVERLAY_CONSTANTS
) as (keyof ItemOverlayConstants)[];

export default createGlobalDataProcessor(({ manifest }) => {
  const rawConstants = manifest.DestinyInventoryItemConstantsDefinition?.["1"];
  const itemConstants = { ...DEFAULT_ITEM_OVERLAY_CONSTANTS };

  if (rawConstants) {
    for (const key of OVERLAY_KEYS) {
      const value = rawConstants[key];
      if (value) {
        itemConstants[key] = value;
      }
    }
  }

  return { itemConstants };
});
