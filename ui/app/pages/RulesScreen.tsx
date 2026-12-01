import React, { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Button } from "@dynatrace/strato-components/buttons";

import {
  useAllProfilesScope,
  useProfileId,
  useProfiles,
} from "../lib/config/ProfileContext";
import { Rules } from "./Rules";
import { AllRulesView } from "./rules/AllRulesView";

/**
 * The Rules screen follows the one profile selector in the top bar: "All profiles" shows every
 * profile's rules side by side (read-only), a single profile shows its editor. A `?scope=` link
 * (`/rules?scope=all`) sets that choice once and is then dropped from the address.
 */
export const RulesScreen = () => {
  const [params, setParams] = useSearchParams();
  const { profiles, setProfileId } = useProfiles();
  const profileId = useProfileId();
  const { allProfiles, setAllProfiles } = useAllProfilesScope();

  const requested = params.get("scope");
  useEffect(() => {
    if (requested !== "all" && requested !== "profile") return;
    if (requested === "all") setAllProfiles(true);
    setParams({}, { replace: true });
  }, [requested, setAllProfiles, setParams]);

  const edit = useCallback((id: string) => setProfileId(id), [setProfileId]);

  if (allProfiles) return <AllRulesView onEdit={edit} />;

  return (
    <Flex flexDirection="column">
      {profiles.length > 1 && (
        <Flex paddingX={32} paddingTop={24}>
          <Button variant="default" onClick={() => setAllProfiles(true)}>
            &larr; All profiles
          </Button>
        </Flex>
      )}
      {/* Remounted when the profile changes: Rules holds local edit state. */}
      <Rules key={profileId} />
    </Flex>
  );
};
