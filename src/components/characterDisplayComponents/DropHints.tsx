import classnames from "classnames";
import React from "react";

import {
  ProgressionHint,
  ProgressionHintKind,
} from "../../services/character-data/progression-hints";

import STYLES from "./PowerHints.module.scss";

const HINT_CLASS_MAP: Record<ProgressionHintKind, string | undefined> = {
  power: STYLES.worldDropHint,
  infuse: STYLES.legendaryWorldDropHint,
  tier: STYLES.pinnacleHint,
  upgrade: STYLES.powerfulHint,
};

const DropHintRow = ({ hint }: { hint: ProgressionHint }) => (
  <div
    className={classnames(
      STYLES.hint,
      STYLES.dropHint,
      HINT_CLASS_MAP[hint.kind]
    )}
  >
    <span className={STYLES.hintHeadline}>
      {hint.shared ? <span className={STYLES.sharedTag}>Shared</span> : null}
      <span>{hint.title}</span>
    </span>
    <div className={STYLES.hintExtra}>
      <div className={STYLES.hintExtraInner}>
        {hint.details.map((line, index) => (
          <div key={index}>{line}</div>
        ))}
      </div>
    </div>
  </div>
);

export const DropHints = ({ hints }: { hints: ProgressionHint[] }) => (
  <>
    {hints.map((hint) => (
      <DropHintRow key={hint.id} hint={hint} />
    ))}
  </>
);
