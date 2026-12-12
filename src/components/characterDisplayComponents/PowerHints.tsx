import React, { useContext } from "react";

import {
  ACCOUNT_WIDE_CHARACTER_ID,
  ITEM_POWER_REWARD_FLOOR,
} from "../../constants";
import { CharacterDataContext } from "../../contexts/CharacterDataContext";
import { SettingsContext } from "../../contexts/SettingsContext";
import {
  buildProgressionHints,
  ProgressionHint,
} from "../../services/character-data/progression-hints";

import { DropHints } from "./DropHints";
import { EngramHints } from "./EngramHints";
import { Power } from "./Power";
import STYLES from "./PowerHints.module.scss";

interface PowerHintsProps {
  characterId: string;
  useUnrestrictedPower?: boolean;
  onChangeUseUnrestrictedPower?: (newValue: boolean) => void;
}

export const PowerHints = ({
  characterId,
  useUnrestrictedPower = true,
  onChangeUseUnrestrictedPower = () => {},
}: PowerHintsProps) => {
  const { characterData } = useContext(CharacterDataContext);
  const { settings } = useContext(SettingsContext);

  const thisCharacterData = characterData?.characters[characterId];

  if (!thisCharacterData) {
    return null;
  }

  const isAccountCharacter = characterId === ACCOUNT_WIDE_CHARACTER_ID;
  const { accountPower } = characterData.global;
  const { minPower } = thisCharacterData.topItems;

  const useUnrestricted =
    Boolean(useUnrestrictedPower) &&
    thisCharacterData.unrestricted.averagePower >
      thisCharacterData.topItems.averagePower;
  const activeSummary = useUnrestricted
    ? thisCharacterData.unrestricted
    : thisCharacterData.topItems;

  const hintResult = buildProgressionHints({
    isAccountCard: isAccountCharacter,
    className: thisCharacterData.className,
    characterOverallPower: activeSummary.overallPower,
    characterAveragePower: activeSummary.averagePower,
    accountOverallPower: accountPower.overallPower,
    displayAccountWidePower: Boolean(settings.displayAccountWidePower),
    targetTier: settings.targetGearTier,
    itemsBySlot: activeSummary.topItemsBySlot,
    bestTierBySlot: thisCharacterData.progression?.bestTierBySlot,
  });

  const combinedHints = [
    hintResult.powerHint,
    ...hintResult.qualityHints,
  ].filter((hint): hint is ProgressionHint => Boolean(hint));

  const canGainMultipleExoticsPower =
    !isAccountCharacter &&
    thisCharacterData.unrestricted.averagePower >
      thisCharacterData.topItems.averagePower;

  const engramBaselinePower = settings.displayAccountWidePower
    ? Math.max(activeSummary.overallPower, accountPower.overallPower)
    : activeSummary.overallPower;

  return (
    <div className={STYLES.hints}>
      <DropHints hints={combinedHints} />

      {canGainMultipleExoticsPower ? (
        <label className={STYLES.toggleCheckbox}>
          Include multiple exotics
          <input
            type="checkbox"
            checked={useUnrestrictedPower}
            onChange={() => onChangeUseUnrestrictedPower(!useUnrestrictedPower)}
          />
          <span className={STYLES.switch} />
        </label>
      ) : null}

      {!isAccountCharacter ? (
        <EngramHints
          engrams={thisCharacterData.engrams}
          overallPower={engramBaselinePower}
          minPower={minPower}
        />
      ) : null}

      {hintResult.collectionsCatchUp ? (
        <div className={STYLES.collectionsCatchUpHint}>
          <div>
            New drops or <strong>Collections pulls</strong> immediately raise{" "}
            {hintResult.collectionsCatchUp.laggingSlots.join(", ")} up to{" "}
            <Power>{ITEM_POWER_REWARD_FLOOR}</Power>.
          </div>
        </div>
      ) : null}
    </div>
  );
};
