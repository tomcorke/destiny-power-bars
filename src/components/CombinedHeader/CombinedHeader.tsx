import React from "react";

import ForceRefresh from "../ForceRefresh";
import LogOut from "../LogOut";
import MembershipSelect from "../MembershipSelect";
import Settings from "../Settings";
import TargetTierToggle from "../TargetTierToggle";

import STYLES from "./CombinedHeader.module.scss";

const CombinedHeader = () => {
  return (
    <div className={STYLES.combinedHeader}>
      <ForceRefresh />
      <MembershipSelect />
      <TargetTierToggle />
      <LogOut />
      <Settings />
    </div>
  );
};

export default CombinedHeader;
