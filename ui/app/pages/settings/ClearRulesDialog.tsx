import { errorText } from "../../lib/errorText";
import React, { useState } from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Strong, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Modal } from "@dynatrace/strato-components/overlays";

import { clearProfileRules } from "../../lib/config/profileCleanup";
import { notifyStateChanged } from "../../lib/config/stateEvents";
import { rulesKeyFor } from "../../lib/config/profiles";
import type { StatusMessage } from "../../components/StatusLine";

/**
 * Confirms and runs "delete all rules" for one profile. Empties the rules but keeps the profile: its
 * matcher, fallback severity and pipeline stay, so a large rule set can be started over without
 * recreating anything around it. Deployed processors are unaffected until the next deploy, which is
 * what makes this safe to offer.
 */
export const ClearRulesDialog = ({
  target,
  total,
  onClose,
  onDone,
}: {
  target: { id: string; name: string } | null;
  total: number;
  onClose: () => void;
  onDone: (note: StatusMessage) => void;
}) => {
  const [working, setWorking] = useState(false);

  const clear = () => {
    if (!target) return;
    setWorking(true);
    clearProfileRules(target.id)
      .then(() => {
        notifyStateChanged(rulesKeyFor(target.id));
        onDone({
          ok: true,
          text: `Rules deleted in "${target.name}". The deployed pipeline still has the old ones until you deploy again.`,
        });
      })
      .catch((e: Error) =>
        onDone({
          ok: false,
          text: `Could not delete the rules in "${target.name}": ${errorText(e)}`,
        }),
      )
      .finally(() => {
        setWorking(false);
        onClose();
      });
  };

  return (
    <Modal
      title={`Delete all rules in "${target?.name ?? ""}"?`}
      show={target !== null}
      size="small"
      onDismiss={() => !working && onClose()}
      footer={
        <Flex gap={8}>
          <Button
            variant="accent"
            color="critical"
            disabled={working}
            onClick={clear}
          >
            {working ? "Deleting..." : `Delete ${total} rules`}
          </Button>
          <Button variant="emphasized" disabled={working} onClick={onClose}>
            Cancel
          </Button>
        </Flex>
      }
    >
      <Flex flexDirection="column" gap={12}>
        <Text>
          Deletes every rule and exception in this profile. This cannot be
          undone. The profile, its matcher and its pipeline stay.
        </Text>
        <Text>
          <Strong>Events keep their severity</Strong> until you deploy again. An
          empty deploy gives every event the &quot;when no rule matches&quot;
          setting.
        </Text>
      </Flex>
    </Modal>
  );
};
