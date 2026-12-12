import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DropHints } from "./DropHints";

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

describe("DropHints", () => {
  it("renders progression hints, shared tags, and tooltip rationale lines", async () => {
    await act(() => {
      root.render(
        <DropHints
          hints={[
            {
              id: "quality-infuse",
              kind: "infuse",
              shared: true,
              title: "Infuse Vault T5 into Power Weapon (Mistral Lift).",
              details: ["Own T5 piece at 398✧ in Vault."],
            },
          ]}
        />
      );
    });

    expect(container.textContent).toContain("Shared");
    expect(container.textContent).toContain(
      "Infuse Vault T5 into Power Weapon (Mistral Lift)."
    );
    expect(container.textContent).toContain("Own T5 piece at 398✧ in Vault.");
  });
});
