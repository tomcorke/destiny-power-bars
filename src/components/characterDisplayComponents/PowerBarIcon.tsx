import { ItemLocation } from "bungie-api-ts/destiny2";
import classnames from "classnames";
import React from "react";

import { GEAR_TIER_COLORS } from "../../constants";
import { ItemOverlayConstants } from "../../services/character-data/processors/item-constants";

import STYLES from "./PowerBar.module.scss";

export interface PowerBarIconProps {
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
  location?: ItemLocation;
  itemConstants?: ItemOverlayConstants;
  title: string;
  alt: string;
}

const BUNGIE_ROOT = "https://www.bungie.net";

const TierPipsSvg = ({ gearTier }: { gearTier: number }) => {
  if (gearTier <= 0) {
    return null;
  }
  const color = GEAR_TIER_COLORS[gearTier] ?? "#edf3ed";
  const centers = [32.5, 45.5, 58.5, 71.5, 84.5].slice(0, gearTier);
  return (
    <svg className={STYLES.tileLayer} style={{ zIndex: 4 }} viewBox="0 0 96 96">
      {centers.map((cy) => (
        <polygon
          key={cy}
          points={`13.7,${cy - 5.4} 19.1,${cy} 13.7,${cy + 5.4} 8.3,${cy}`}
          fill={color}
          stroke="rgba(0,0,0,0.68)"
          strokeWidth={1.2}
        />
      ))}
    </svg>
  );
};

const CraftAndEnhanceLayers = ({
  isCrafted,
  isEnhanced,
  itemConstants,
}: {
  isCrafted?: boolean;
  isEnhanced?: boolean;
  itemConstants?: ItemOverlayConstants;
}) => {
  if (!isCrafted && !isEnhanced) {
    return null;
  }
  if (!itemConstants) {
    return isCrafted ? (
      <div className={STYLES.craftedOverlay} />
    ) : (
      <div className={STYLES.enhancedOverlay} />
    );
  }
  const badgePath = isCrafted
    ? itemConstants.craftedOverlayPath
    : itemConstants.enhancedItemOverlayPath;
  return (
    <>
      <img
        className={STYLES.tileLayer}
        style={{ zIndex: 1 }}
        src={`${BUNGIE_ROOT}${itemConstants.craftedBackgroundPath}`}
        alt=""
      />
      <img
        className={STYLES.tileLayer}
        style={{ zIndex: 5 }}
        src={`${BUNGIE_ROOT}${badgePath}`}
        alt=""
      />
    </>
  );
};

const MasterworkLayer = ({
  isMasterworked,
  isExotic,
  itemConstants,
}: {
  isMasterworked?: boolean;
  isExotic?: boolean;
  itemConstants?: ItemOverlayConstants;
}) => {
  if (!isMasterworked) {
    return null;
  }
  if (!itemConstants) {
    return <div className={STYLES.masterworkOverlay} />;
  }
  const overlayPath = isExotic
    ? itemConstants.masterworkExoticOverlayPath
    : itemConstants.masterworkOverlayPath;
  return (
    <img
      className={classnames(STYLES.tileLayer, STYLES.mwGlow)}
      style={{ zIndex: 1 }}
      src={`${BUNGIE_ROOT}${overlayPath}`}
      alt=""
    />
  );
};

const WatermarkAndBadges = ({
  icon,
  iconWatermark,
  gearTier,
  isFeatured,
  itemConstants,
}: {
  icon?: string;
  iconWatermark?: string;
  gearTier: number;
  isFeatured?: boolean;
  itemConstants?: ItemOverlayConstants;
}) => (
  <>
    {iconWatermark && itemConstants ? (
      <img
        className={STYLES.tileLayer}
        style={{ zIndex: 2 }}
        src={`${BUNGIE_ROOT}${itemConstants.watermarkDropShadowPath}`}
        alt=""
      />
    ) : null}
    {iconWatermark ? (
      <div
        className={STYLES.watermark}
        style={{
          backgroundImage: `url('${BUNGIE_ROOT}${iconWatermark}')`,
        }}
      />
    ) : null}
    {icon ? <TierPipsSvg gearTier={gearTier} /> : null}
    {icon && isFeatured && itemConstants ? (
      <img
        className={STYLES.tileLayer}
        style={{ zIndex: 5 }}
        src={`${BUNGIE_ROOT}${itemConstants.featuredItemFlagPath}`}
        alt=""
      />
    ) : null}
  </>
);

const LocationAndStatusOverlays = ({
  icon,
  location,
  hasDeepsightResonance,
}: {
  icon?: string;
  location?: ItemLocation;
  hasDeepsightResonance?: boolean;
}) => {
  if (!icon) {
    return null;
  }
  return (
    <>
      {location === 2 ? <div className={STYLES.vaultOverlay} /> : null}
      {location === 4 ? <div className={STYLES.postmasterOverlay} /> : null}
      {hasDeepsightResonance ? (
        <div className={STYLES.deepsightOverlay} />
      ) : null}
    </>
  );
};

export const PowerBarIcon = ({
  icon,
  iconWatermark,
  gearTier = 0,
  isExotic,
  isHolofoil,
  isFeatured,
  isMasterworked,
  isCrafted,
  isEnhanced,
  hasDeepsightResonance,
  location,
  itemConstants,
  title,
  alt,
}: PowerBarIconProps) => {
  const holofoilPath =
    gearTier > 0
      ? itemConstants?.holofoil900BackgroundOverlayPath
      : itemConstants?.holofoilBackgroundOverlayPath;

  return (
    <div
      className={classnames(STYLES.iconWrapper, {
        [STYLES.exotic!]: isExotic,
        [STYLES.masterworkFrame!]: isMasterworked && Boolean(itemConstants),
      })}
      title={title}
    >
      {icon ? (
        <>
          <img
            className={STYLES.icon}
            src={`${BUNGIE_ROOT}${icon}`}
            alt={alt}
          />
          {isHolofoil && holofoilPath ? (
            <img
              className={STYLES.tileLayer}
              style={{ zIndex: 1 }}
              src={`${BUNGIE_ROOT}${holofoilPath}`}
              alt=""
            />
          ) : null}
          <MasterworkLayer
            isMasterworked={isMasterworked}
            isExotic={isExotic}
            itemConstants={itemConstants}
          />
          <CraftAndEnhanceLayers
            isCrafted={isCrafted}
            isEnhanced={isEnhanced}
            itemConstants={itemConstants}
          />
        </>
      ) : null}
      <WatermarkAndBadges
        icon={icon}
        iconWatermark={iconWatermark}
        gearTier={gearTier}
        isFeatured={isFeatured}
        itemConstants={itemConstants}
      />
      <LocationAndStatusOverlays
        icon={icon}
        location={location}
        hasDeepsightResonance={hasDeepsightResonance}
      />
    </div>
  );
};
