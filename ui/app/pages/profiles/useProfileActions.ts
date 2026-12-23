import { type Dispatch, type SetStateAction, useState } from "react";

import { stateClient } from "@dynatrace-sdk/client-state";

import { errorText } from "../../lib/errorText";
import {
  clearProfileRules,
  deleteProfileRules,
} from "../../lib/config/profileCleanup";
import { planDuplicate } from "../../lib/config/duplicateProfile";
import {
  DEFAULT_PROFILE_ID,
  listProfiles,
  removedProfileIds,
  rulesKeyFor,
} from "../../lib/config/profiles";
import { readProfileRulesChecked } from "../../lib/config/readAllRules";
import { notifyStateChanged } from "../../lib/config/stateEvents";
import {
  type ProfilesPatch,
  useSaveProfiles,
} from "../../lib/config/useRegistry";
import { downloadTextFile } from "../../lib/backup/backupFile";
import { downloadPipelineBackup } from "../../lib/backup/liveBackup";
import {
  makeRulesExport,
  rulesExportFileName,
} from "../../lib/backup/rulesExport";
import { readLivePipeline } from "../../lib/deploy/pipelineApi";
import { uninstallPipeline } from "../../lib/deploy/uninstall";
import type { Profile, RoleRegistry } from "../../lib/types/registry";
import type { FirstFields, Row } from "./profileRows";

interface ProfileActionsInput {
  registry: RoleRegistry | null;
  /** Profiles as stored, and as drafted on screen. */
  stored: Profile[];
  draft: Profile[] | null;
  setDraft: Dispatch<SetStateAction<Profile[] | null>>;
  savedCatchAll: string | null;
  profileId: string;
  setProfileId: (id: string) => void;
  refetch: () => unknown;
  refreshFlowStatus: () => void;
  /** Registry-level drafts saved with the profiles (undefined = unchanged). */
  drafts: {
    catchAll: string | null | undefined;
    defaultName: string | undefined;
    first: FirstFields | undefined;
    order: string[] | undefined;
  };
  clearRegistryDrafts: () => void;
  /** Called when a removal finished, so the screen can close its dialog. */
  onRemoved: () => void;
}

/** What the Profiles screen writes: create, duplicate, remove and save. Orchestration only, no UI. */
export function useProfileActions({
  registry,
  stored,
  draft,
  setDraft,
  savedCatchAll,
  profileId,
  setProfileId,
  refetch,
  refreshFlowStatus,
  drafts,
  clearRegistryDrafts,
  onRemoved,
}: ProfileActionsInput) {
  const saveProfiles = useSaveProfiles();
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [cleanupNote, setCleanupNote] = useState<string | null>(null);

  const createProfile = async (p: Profile, options: { catchAll: boolean }) => {
    if (draft === null) return;
    const next = [...draft, p];
    // Making it the catch-all moves the single flag to it: there is never a second one.
    await saveProfiles(
      next,
      options.catchAll ? { catchAllProfileId: p.id } : {},
    );
    setDraft(next);
    await refetch();
    setProfileId(p.id);
    refreshFlowStatus();
  };

  /** Copies a saved profile: a new profile with the source's rules, under a new name and matcher. */
  const duplicateNow = async (
    sourceId: string,
    name: string,
    matcher: string,
  ) => {
    if (!registry || draft === null) return;
    const read = await readProfileRulesChecked(
      { ...registry, profiles: stored },
      sourceId,
    );
    if (!read || read.failed)
      throw new Error("Its rules could not be read, so nothing was copied.");
    const { profile, rules } = planDuplicate(
      { ...registry, profiles: draft },
      sourceId,
      name,
      matcher,
      read.rules,
    );
    const next = [...draft, profile];
    await saveProfiles(next, {});
    setDraft(next);
    await refetch();
    const key = rulesKeyFor(profile.id);
    try {
      await stateClient.setAppState({
        key,
        body: { value: JSON.stringify(rules) },
      });
      notifyStateChanged(key);
      setCleanupNote(
        `Duplicated "${read.profileName}" as "${profile.name}": ${rules.length} rule${rules.length === 1 ? "" : "s"} copied. It is not deployed and has no route yet.`,
      );
    } catch {
      setCleanupNote(
        `"${profile.name}" was created, but its rules could not be copied. Add them on Rules, or remove it and duplicate again.`,
      );
    }
    refreshFlowStatus();
  };

  /** Removes a profile at once: optional backup, then its pipeline and route, the profile, its rules. */
  const removeProfileNow = async (
    p: Pick<Row, "id" | "name" | "pipelineCustomId" | "isDefault"> | null,
    withBackup: boolean,
  ) => {
    if (!p || !registry) return;
    if (listProfiles(registry).length <= 1)
      throw new Error(
        "It is the only profile. Create another one before removing it.",
      );
    const live = await readLivePipeline(p.pipelineCustomId).catch(() => null);
    if (withBackup) {
      const read = await readProfileRulesChecked(
        { ...registry, profiles: stored },
        p.id,
      );
      if (!read || read.failed)
        throw new Error(
          "Its rules could not be read to back them up, so nothing was removed.",
        );
      // The first profile is the registry's own fields, so its backup carries the whole registry.
      const file = makeRulesExport(
        p.isDefault
          ? registry
          : { ...registry, profiles: stored.filter((x) => x.id === p.id) },
        { [p.id]: read.rules },
      );
      downloadTextFile(
        JSON.stringify(file, null, 2),
        rulesExportFileName(file.createdAt),
      );
      if (live) downloadPipelineBackup(live);
    }
    if (live) {
      try {
        await uninstallPipeline(p.pipelineCustomId);
      } catch (e) {
        throw new Error(
          `Its pipeline could not be uninstalled, so nothing was removed: ${errorText(e)}`,
          { cause: e },
        );
      }
    }
    // Removing the catch-all also clears the flag, so nothing is left pointing at it.
    const clearCatchAll =
      savedCatchAll === p.id ? { catchAllProfileId: null } : {};
    if (p.isDefault) {
      await saveProfiles(stored, {
        ...clearCatchAll,
        defaultProfileRemoved: true,
      });
    } else {
      await saveProfiles(
        stored.filter((x) => x.id !== p.id),
        clearCatchAll,
      );
      setDraft((d) => (d ? d.filter((x) => x.id !== p.id) : d));
    }
    await refetch();
    try {
      if (p.isDefault) await clearProfileRules(p.id);
      else await deleteProfileRules(p.id);
      setCleanupNote(
        `Removed "${p.name}": its rules${live ? ", pipeline and route" : ""} are deleted.`,
      );
    } catch {
      setCleanupNote(
        `Removed "${p.name}", but its stored rules could not be deleted. They are no longer used.`,
      );
    }
    notifyStateChanged(rulesKeyFor(p.id));
    if (profileId === p.id) {
      const left = listProfiles({
        ...registry,
        defaultProfileRemoved: p.isDefault
          ? true
          : registry.defaultProfileRemoved,
        profiles: p.isDefault ? stored : stored.filter((x) => x.id !== p.id),
      });
      setProfileId(left[0]?.id ?? DEFAULT_PROFILE_ID);
    }
    onRemoved();
    refreshFlowStatus();
  };

  const save = () => {
    if (draft === null) return;
    setSaveState("saving");
    setSaveError(null);
    const removed = removedProfileIds(stored, draft);
    const patch: ProfilesPatch = {};
    if (drafts.catchAll !== undefined)
      patch.catchAllProfileId = drafts.catchAll;
    if (drafts.defaultName !== undefined)
      patch.defaultProfileName = drafts.defaultName.trim();
    if (drafts.first !== undefined) patch.firstProfile = drafts.first;
    if (drafts.order !== undefined) patch.profileOrder = drafts.order;
    saveProfiles(draft, patch)
      .then(() => refetch())
      .then(() => {
        clearRegistryDrafts();
      })
      .then(async () => {
        const results = await Promise.allSettled(
          removed.map((id) => deleteProfileRules(id)),
        );
        const failed = results.filter((r) => r.status === "rejected").length;
        const cleared = results.filter(
          (r) => r.status === "fulfilled" && r.value === "cleared",
        ).length;
        setCleanupNote(
          removed.length === 0
            ? null
            : failed > 0
              ? `${failed} removed profile(s) could not have their stored rules deleted. They are no longer used.`
              : cleared > 0
                ? "Removed profiles' rules were emptied (deleting needs the new permission: restart the dev server to grant it)."
                : "Removed profiles' stored rules were deleted.",
        );
        setSaveState("saved");
        refreshFlowStatus();
      })
      .catch((e: Error) => {
        setSaveState("error");
        setSaveError(errorText(e));
      });
  };
  return {
    createProfile,
    duplicateNow,
    removeProfileNow,
    save,
    saveState,
    saveError,
    cleanupNote,
  };
}
