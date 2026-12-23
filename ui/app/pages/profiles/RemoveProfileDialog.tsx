import React, { useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import {
  Paragraph,
  Strong,
  Text,
} from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Checkbox, TextInput } from "@dynatrace/strato-components/forms";
import { Modal } from "@dynatrace/strato-components/overlays";
import { CriticalIcon } from "@dynatrace/strato-icons";

import { errorText } from "../../lib/errorText";
import type { Row } from "./profileRows";

interface RemoveProfileDialogProps {
  profile: Pick<Row, "id" | "name" | "pipelineCustomId"> | null;
  deployed: boolean;
  checked: boolean;
  /** Stored rules of the profile (from the shared fleet read); null while unknown or unreadable. */
  ruleCount: number | null;
  /** Does the whole removal (backup, uninstall, delete); rejects with a readable message on failure. */
  onConfirm: (backup: boolean) => Promise<void>;
  onCancel: () => void;
}

/**
 * Removing a profile deletes it at once: its rules, and its pipeline and route from the tenant. Because
 * that cannot be undone, the person types the profile's name to confirm, and can save a backup first:
 * the profile's rules and settings (importable again under Settings) and, if deployed, its pipeline.
 */
export const RemoveProfileDialog = ({
  profile,
  deployed,
  checked,
  ruleCount,
  onConfirm,
  onCancel,
}: RemoveProfileDialogProps) => {
  const [backup, setBackup] = useState(true);
  const [typed, setTyped] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = profile !== null && typed.trim() === profile.name;

  const remove = async () => {
    if (!profile || !matches) return;
    setError(null);
    setWorking(true);
    try {
      await onConfirm(backup);
      setTyped("");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setWorking(false);
    }
  };

  return (
    <Modal
      title={`Remove profile "${profile?.name ?? ""}"?`}
      show={profile !== null}
      size="small"
      onDismiss={() => {
        if (working) return;
        setTyped("");
        setError(null);
        onCancel();
      }}
      footer={
        <Flex gap={8}>
          <Button
            variant="accent"
            color="critical"
            disabled={working || !matches}
            onClick={() => void remove()}
          >
            {working ? "Removing..." : "Remove profile"}
          </Button>
          <Button
            variant="default"
            disabled={working}
            onClick={() => {
              setTyped("");
              setError(null);
              onCancel();
            }}
          >
            Cancel
          </Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={12}>
        <Text>
          Permanently deletes its {ruleCount ?? "stored"} rule
          {ruleCount === 1 ? "" : "s"}
          {deployed ? ", pipeline and route" : ""}. Severities already written
          stay.
        </Text>
        {!deployed && !checked && (
          <Text>
            Could not check whether its pipeline is deployed: if it is,
            uninstall it on the Pipeline screen first.
          </Text>
        )}
        <Checkbox value={backup} onChange={setBackup} disabled={working}>
          Download a backup first: its rules and settings
          {deployed ? " and its pipeline" : ""}
        </Checkbox>
        <Flex flexDirection="column" gap={2}>
          <Paragraph>
            Type <Strong>{profile?.name ?? ""}</Strong> to confirm
          </Paragraph>
          <TextInput
            value={typed}
            onChange={setTyped}
            disabled={working}
            placeholder={profile?.name ?? ""}
            aria-label="Type the profile name to confirm"
          />
        </Flex>
        {error && (
          <Flex gap={8} alignItems="center">
            <CriticalIcon />
            <Text>{error}</Text>
          </Flex>
        )}
      </Flex>
    </Modal>
  );
};
