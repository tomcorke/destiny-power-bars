import classnames from "classnames";
import React, { useContext } from "react";

import { GEAR_TIER_COLORS, TARGET_GEAR_TIERS } from "../../constants";
import { SettingsContext } from "../../contexts/SettingsContext";

import STYLES from "./TargetTierToggle.module.scss";

export const TargetTierToggle = () => {
  const { settings, setSetting } = useContext(SettingsContext);

  return (
    <div
      className={STYLES.targetTierToggle}
      role="group"
      aria-label="Target Gear Tier"
    >
      <span className={STYLES.label}>Target Tier</span>
      {TARGET_GEAR_TIERS.map((tier) => {
        const isActive = settings.targetGearTier === tier;
        return (
          <button
            key={tier}
            type="button"
            className={classnames(STYLES.option, {
              [STYLES.active!]: isActive,
            })}
            style={
              { "--tier-color": GEAR_TIER_COLORS[tier] } as React.CSSProperties
            }
            aria-pressed={isActive}
            title={`Highlight slots below Tier ${tier}`}
            onClick={() => setSetting("targetGearTier", tier)}
          >
            T{tier}
          </button>
        );
      })}
    </div>
  );
};
