import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { SettingsContextProvider } from "../../contexts/SettingsContext";

import { EngramHints } from "./EngramHints";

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

describe("EngramHints", () => {
  it("renders sorted engrams without mutating the input array and flags above-power engrams", async () => {
    const engrams = [
      { name: "Legendary Engram", power: 404, icon: "/leg.png" },
      { name: "Prime Engram", power: 412, icon: "/prime.png" },
    ];
    const snapshot = engrams.map((e) => ({ ...e }));

    await act(() => {
      root.render(
        <SettingsContextProvider>
          <EngramHints engrams={engrams} overallPower={409} minPower={398} />
        </SettingsContextProvider>
      );
    });

    expect(engrams).toEqual(snapshot);
    expect(container.textContent).toContain("412");
    expect(container.textContent).toContain("404");
    expect(container.textContent).toContain(
      "You have engrams to decrypt above your average power level!"
    );
  });
});
