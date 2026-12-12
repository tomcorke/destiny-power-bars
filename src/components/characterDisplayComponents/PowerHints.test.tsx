import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ORDERED_ITEM_SLOTS } from "../../constants";
import { CharacterDataContext } from "../../contexts/CharacterDataContext";
import { SettingsContextProvider } from "../../contexts/SettingsContext";
import { PowerBarsCharacterData } from "../../services/character-data";

import { PowerHints } from "./PowerHints";

let root: Root;
let container: HTMLDivElement;

const makeSlotMap = (minPower: number) =>
  Object.fromEntries(
    ORDERED_ITEM_SLOTS.map((slotName, i) => [
      slotName,
      {
        itemInstanceId: `id-${slotName}`,
        slotName,
        name: `Item ${slotName}`,
        power: i === 0 ? minPower : 410,
        gearTier: 5,
        isExotic: false,
        isWeapon: i < 3,
        isHolofoil: false,
        isFeatured: false,
        icon: "/i.jpg",
        watermark: "/w.png",
        isCrafted: false,
        isEnhanced: false,
        isMasterwork: true,
        hasDeepsightResonance: false,
        classType: 0,
        location: 1,
        state: 4,
        itemType: slotName,
        isEquipped: true,
      },
    ])
  );

const mockCharacterData = {
  global: {
    accountPower: { overallPower: 409, averagePower: 409, minPower: 405 },
    accountPowerBySlot: {},
    artifact: undefined,
    itemConstants: undefined,
  },
  characters: {
    titan: {
      characterId: "titan",
      className: "titan",
      engrams: [{ name: "Prime Engram", power: 400, icon: "/engram.png" }],
      topItems: {
        overallPower: 408,
        averagePower: 408.5,
        minPower: 398,
        topItemsBySlot: makeSlotMap(398),
      },
      unrestricted: {
        overallPower: 409,
        averagePower: 409.375,
        minPower: 405,
        topItemsBySlot: makeSlotMap(405),
      },
      progression: { bestTierBySlot: {} },
    },
  },
} as unknown as PowerBarsCharacterData;

const renderPowerHints = async (useUnrestrictedPower: boolean) => {
  const ctxValue = {
    characterData: mockCharacterData,
  } as React.ContextType<typeof CharacterDataContext>;
  await act(() => {
    root.render(
      <SettingsContextProvider>
        <CharacterDataContext.Provider value={ctxValue}>
          <PowerHints
            characterId="titan"
            useUnrestrictedPower={useUnrestrictedPower}
          />
        </CharacterDataContext.Provider>
      </SettingsContextProvider>
    );
  });
};

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  localStorage.clear();
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(async () => {
  await act(() => root.unmount());
  localStorage.clear();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
});

describe("PowerHints engram filtering", () => {
  it("uses unrestricted minPower when multiple exotics are active so 400 engrams <= 405 are filtered", async () => {
    await renderPowerHints(true);
    expect(container.textContent).not.toContain("Engrams:");

    await renderPowerHints(false);
    expect(container.textContent).toContain("Engrams:");
    expect(container.textContent).toContain("400");
  });
});
