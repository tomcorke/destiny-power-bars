import React, { useContext } from "react";

import { ITEM_POWER_POWERFUL_CAP, ORDERED_ITEM_SLOTS } from "../../constants";
import { CharacterDataContext } from "../../contexts/CharacterDataContext";
import { SettingsContext } from "../../contexts/SettingsContext";
import { classifySlotProgression } from "../../services/character-data/slot-progression";
import { PowerBySlot } from "../../types";

import { PowerBar } from "./PowerBar";
import STYLES from "./PowerBars.module.scss";

const classItemNames: { [key: string]: string } = {
  hunter: "Hunter Cloak",
  titan: "Titan Mark",
  warlock: "Warlock Bond",
};
const slotFullNames = (className: string): { [key: string]: string } => ({
  chest: "Chest Armor",
  classItem: classItemNames[className]!,
  energy: "Energy Weapon",
  gloves: "Gauntlets",
  head: "Helmet",
  kinetic: "Kinetic Weapon",
  legs: "Leg Armor",
  power: "Power Weapon",
});

type PowerBarsProps = {
  characterId: string;
  useUnrestrictedPower?: boolean;
};

const getPowerDisplayBounds = ({
  powerBySlot,
  accountPowerBySlot,
  displayAccountWidePower,
}: {
  powerBySlot: PowerBySlot;
  accountPowerBySlot: Record<string, number>;
  displayAccountWidePower: boolean;
}) => {
  const minItemPower = Math.min(...Object.values(powerBySlot));
  const minPowerToDisplay =
    minItemPower > ITEM_POWER_POWERFUL_CAP
      ? ITEM_POWER_POWERFUL_CAP - 10
      : Math.max(Math.floor(minItemPower / 50) * 50 - 50, 0);

  const valuesToConsider = Object.values(powerBySlot);
  if (displayAccountWidePower) {
    valuesToConsider.push(...Object.values(accountPowerBySlot));
  }
  const maxItemPower = Math.max(...valuesToConsider);
  const maxItemPowerGrouping =
    ITEM_POWER_POWERFUL_CAP - maxItemPower < 50 ? 10 : 50;
  const maxPowerToDisplay =
    Math.ceil(maxItemPower / maxItemPowerGrouping) * maxItemPowerGrouping;

  return { minPowerToDisplay, maxPowerToDisplay };
};

export const PowerBars = ({
  characterId,
  useUnrestrictedPower,
}: PowerBarsProps) => {
  const { characterData } = useContext(CharacterDataContext);
  const { settings } = useContext(SettingsContext);

  const thisCharacterData = characterData?.characters[characterId];

  if (!thisCharacterData) {
    return null;
  }

  const useUnrestricted =
    Boolean(useUnrestrictedPower) &&
    thisCharacterData.unrestricted.averagePower >
      thisCharacterData.topItems.averagePower;
  const activeSummary = useUnrestricted
    ? thisCharacterData.unrestricted
    : thisCharacterData.topItems;

  const overallPower = activeSummary.overallPower;
  const itemsBySlot = activeSummary.topItemsBySlot;

  // Get power by slot, using overall power if slot data does not exist
  const powerBySlot = ORDERED_ITEM_SLOTS.reduce((slots, slotName) => {
    const item = itemsBySlot?.[slotName];
    return { ...slots, [slotName]: item?.power || overallPower };
  }, {} as PowerBySlot);

  const { minPowerToDisplay, maxPowerToDisplay } = getPowerDisplayBounds({
    powerBySlot,
    accountPowerBySlot: characterData.global.accountPowerBySlot,
    displayAccountWidePower: Boolean(settings.displayAccountWidePower),
  });

  const range = maxPowerToDisplay - minPowerToDisplay;
  const perc =
    Math.floor(((overallPower - minPowerToDisplay) / range) * 1000) / 10;

  return (
    <div className={STYLES.powerBars}>
      <div className={STYLES.powerRange}>
        <div className={STYLES.minPower}>{minPowerToDisplay}</div>
        <div className={STYLES.rangeLine} />
        <div className={STYLES.maxPower}>{maxPowerToDisplay}</div>
      </div>
      <div className={STYLES.bars}>
        {Object.entries(powerBySlot).map(([slotName, power]) => {
          const bestItem = itemsBySlot?.[slotName];
          if (!bestItem) {
            return null;
          }

          const accountPowerForSlot =
            characterData.global.accountPowerBySlot[slotName];
          const bestTierItem =
            thisCharacterData.progression?.bestTierBySlot?.[slotName];
          const slotProgression = classifySlotProgression({
            item: bestItem,
            bestTierItem,
            overallPower,
            targetTier: settings.targetGearTier,
          });

          return (
            <PowerBar
              key={`${characterId}_${slotName}`}
              min={minPowerToDisplay}
              max={maxPowerToDisplay}
              value={power}
              avgValue={overallPower}
              label={
                slotFullNames(thisCharacterData.className!)[slotName] ||
                slotName
              }
              icon={bestItem.icon}
              iconWatermark={bestItem.watermark}
              gearTier={bestItem.gearTier}
              isExotic={bestItem.isExotic}
              isHolofoil={bestItem.isHolofoil}
              isFeatured={bestItem.isFeatured}
              isMasterworked={bestItem.isMasterwork}
              isCrafted={bestItem.isCrafted}
              isEnhanced={bestItem.isEnhanced}
              hasDeepsightResonance={bestItem.hasDeepsightResonance}
              itemName={bestItem.name}
              itemType={bestItem.itemType}
              location={bestItem.location}
              isEquipped={bestItem.isEquipped}
              accountMaxValue={accountPowerForSlot}
              badge={slotProgression.badge}
              itemConstants={characterData.global.itemConstants}
            />
          );
        })}
      </div>
      {overallPower < maxPowerToDisplay ? (
        <div className={STYLES.powerLabel}>
          <div className={STYLES.indicator} style={{ left: `${perc}%` }}>
            {overallPower}
          </div>
        </div>
      ) : null}
    </div>
  );
};
