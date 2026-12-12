import { ItemLocation } from "bungie-api-ts/destiny2";
import classnames from "classnames";
import React, { useContext } from "react";

import { GEAR_TIER_COLORS } from "../../constants";
import { SettingsContext } from "../../contexts/SettingsContext";
import { ItemOverlayConstants } from "../../services/character-data/processors/item-constants";
import {
  SlotBadge,
  SlotBadgeKind,
} from "../../services/character-data/slot-progression";

import STYLES from "./PowerBar.module.scss";
import { PowerBarIcon } from "./PowerBarIcon";

interface BarProps {
  min: number;
  max: number;
  value: number;
  avgValue: number;
  label: string;
  icon?: string;
  iconWatermark?: string;
  gearTier?: number;
  isExotic?: boolean;
  isHolofoil?: boolean;
  isFeatured?: boolean;
  isMasterworked?: boolean;
  isCrafted?: boolean;
  isEnhanced?: boolean;
  hasDeepsightResonance?: boolean;
  itemName?: string;
  itemType?: string;
  location?: ItemLocation;
  isEquipped?: boolean;
  accountMaxValue?: number;
  badge?: SlotBadge;
  itemConstants?: ItemOverlayConstants;
}

const BADGE_CLASS_MAP: Record<SlotBadgeKind, string | undefined> = {
  lag: STYLES.badgeLag,
  infuse: STYLES.badgeInfuse,
  upgd: STYLES.badgeUpgrade,
  ok: STYLES.badgeOk,
};

const getLocationLabel = (location?: ItemLocation, isEquipped?: boolean) => {
  switch (location) {
    case 0: // ItemLocation.Unknown:
      return undefined;
    case 1: // ItemLocation.Inventory:
      if (isEquipped) {
        return "Equipped";
      }
      return "Inventory";
    case 2: // ItemLocation.Vault:
      return "Vault";
    case 3: //ItemLocation.Vendor:
      return "Vendor";
    case 4: //ItemLocation.Postmaster:
      return "Postmaster";
    default:
      return undefined;
  }
};

export const PowerBar = ({
  min,
  max,
  value,
  avgValue,
  label,
  icon,
  iconWatermark,
  gearTier,
  isExotic,
  isHolofoil,
  isFeatured,
  isMasterworked,
  isCrafted,
  isEnhanced,
  hasDeepsightResonance,
  itemName,
  itemType,
  location,
  isEquipped,
  accountMaxValue,
  badge,
  itemConstants,
}: BarProps) => {
  const { settings } = useContext(SettingsContext);

  const range = max - min;
  const perc = Math.floor(((value - min) / range) * 1000) / 10;
  const avgPerc = Math.floor(((avgValue - min) / range) * 1000) / 10;

  const accountPerc =
    Math.floor((((accountMaxValue || 0) - min) / range) * 1000) / 10;

  const fullLabelText = `${value} ${label}`;

  const locationLabel = getLocationLabel(location, isEquipped);
  const specificItemLabel = itemName
    ? `${itemName}${locationLabel ? ` (${locationLabel})` : ""}`
    : label;

  const badgeStyle =
    badge?.kind === "ok" && !isExotic && gearTier && gearTier > 0
      ? { color: GEAR_TIER_COLORS[gearTier] }
      : undefined;

  const fullLabel = (
    <span className={STYLES.label}>
      <span
        className={classnames(STYLES.power, {
          [STYLES.max!]: value >= max,
          [STYLES.belowAverage!]: value < avgValue,
        })}
      >
        {value}
      </span>
      <span className={STYLES.slotName} title={specificItemLabel}>
        <span className={STYLES.generalLabel}>{itemType || label}</span>
        <span className={STYLES.specificLabel}>{specificItemLabel}</span>
      </span>
    </span>
  );

  return (
    <div className={STYLES.barWrapper}>
      <PowerBarIcon
        icon={icon}
        iconWatermark={iconWatermark}
        gearTier={gearTier}
        isExotic={isExotic}
        isHolofoil={isHolofoil}
        isFeatured={isFeatured}
        isMasterworked={isMasterworked}
        isCrafted={isCrafted}
        isEnhanced={isEnhanced}
        hasDeepsightResonance={hasDeepsightResonance}
        location={location}
        itemConstants={itemConstants}
        title={specificItemLabel}
        alt={fullLabelText}
      />
      <div className={STYLES.barContainer}>
        {accountMaxValue && settings.displayAccountWidePower ? (
          <div
            className={STYLES.accountMaxBar}
            style={{ width: `${accountPerc}%` }}
          />
        ) : null}
        <div className={STYLES.filledBar} style={{ width: `${perc}%` }} />
        <div className={STYLES.barLine} style={{ left: `${avgPerc}%` }} />
        <div className={STYLES.barForeground}>
          {fullLabel}
          {badge ? (
            <span
              className={classnames(STYLES.badge, BADGE_CLASS_MAP[badge.kind])}
              style={badgeStyle}
            >
              {badge.text}
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
};
