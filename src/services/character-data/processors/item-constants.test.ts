import { describe, expect, it } from "vitest";

import { GlobalProcessorContext } from "..";

import itemConstantsProcessor, {
  DEFAULT_ITEM_OVERLAY_CONSTANTS,
} from "./item-constants";

describe("itemConstants processor", () => {
  it("falls back to default overlay paths when manifest table is absent", () => {
    const context = { manifest: {} } as unknown as GlobalProcessorContext;
    const { data } = itemConstantsProcessor(context);
    expect(data.itemConstants).toEqual(DEFAULT_ITEM_OVERLAY_CONSTANTS);
  });

  it("overrides defaults with manifest paths from hash 1", () => {
    const context = {
      manifest: {
        DestinyInventoryItemConstantsDefinition: {
          "1": {
            masterworkOverlayPath: "/img/custom-mw.png",
            craftedOverlayPath: "/img/custom-crafted.png",
            featuredItemFlagPath: "",
          },
        },
      },
    } as unknown as GlobalProcessorContext;

    const { data } = itemConstantsProcessor(context);
    expect(data.itemConstants.masterworkOverlayPath).toBe("/img/custom-mw.png");
    expect(data.itemConstants.craftedOverlayPath).toBe(
      "/img/custom-crafted.png"
    );
    expect(data.itemConstants.featuredItemFlagPath).toBe(
      DEFAULT_ITEM_OVERLAY_CONSTANTS.featuredItemFlagPath
    );
  });
});
