import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SettingsContextProvider } from "../../contexts/SettingsContext";
import { DEFAULT_ITEM_OVERLAY_CONSTANTS } from "../../services/character-data/processors/item-constants";

import { PowerBar } from "./PowerBar";

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
});

describe("PowerBar", () => {
  it("renders Tier diamond SVG pips, official overlays, and right-edge action badge", async () => {
    await act(() => {
      root.render(
        <SettingsContextProvider>
          <PowerBar
            min={350}
            max={420}
            value={404}
            avgValue={408}
            label="Power Weapon"
            itemName="Mistral Lift"
            itemType="Linear Fusion Rifle"
            icon="/icon.jpg"
            iconWatermark="/wm.png"
            gearTier={5}
            isHolofoil={true}
            isMasterworked={true}
            badge={{ text: "Infuse T5", kind: "infuse" }}
            itemConstants={DEFAULT_ITEM_OVERLAY_CONSTANTS}
          />
        </SettingsContextProvider>
      );
    });

    expect(container.querySelectorAll("polygon")).toHaveLength(5);
    expect(container.textContent).toContain("404");
    expect(container.textContent).toContain("Linear Fusion Rifle");
    expect(container.textContent).toContain("Mistral Lift");
    expect(container.textContent).toContain("Infuse T5");
    const imgs = Array.from(container.querySelectorAll("img")).map((img) =>
      img.getAttribute("src")
    );
    expect(imgs).toContain(
      `https://www.bungie.net${DEFAULT_ITEM_OVERLAY_CONSTANTS.holofoil900BackgroundOverlayPath}`
    );
    expect(imgs).toContain(
      `https://www.bungie.net${DEFAULT_ITEM_OVERLAY_CONSTANTS.masterworkOverlayPath}`
    );
  });
});
