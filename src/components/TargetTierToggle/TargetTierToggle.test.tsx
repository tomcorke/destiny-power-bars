import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SETTINGS_LOCAL_STORAGE_KEY } from "../../constants";
import { SettingsContextProvider } from "../../contexts/SettingsContext";

import { TargetTierToggle } from "./TargetTierToggle";

let root: Root;
let container: HTMLDivElement;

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

describe("TargetTierToggle", () => {
  it("defaults to T5 and persists changes to targetGearTier", async () => {
    await act(() => {
      root.render(
        <SettingsContextProvider>
          <TargetTierToggle />
        </SettingsContextProvider>
      );
    });

    const buttons = Array.from(container.querySelectorAll("button"));
    expect(buttons.map((b) => b.textContent)).toEqual(["T3", "T4", "T5"]);
    expect(buttons[2]?.getAttribute("aria-pressed")).toBe("true");

    await act(() => {
      buttons[1]?.click();
    });

    expect(buttons[1]?.getAttribute("aria-pressed")).toBe("true");
    expect(buttons[2]?.getAttribute("aria-pressed")).toBe("false");
    expect(
      JSON.parse(localStorage.getItem(SETTINGS_LOCAL_STORAGE_KEY)!)
    ).toMatchObject({ targetGearTier: 4 });
  });
});
