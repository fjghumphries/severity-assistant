import React from "react";
import { useNavigate } from "react-router-dom";
import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";

import {
  canAddCondition,
  emptyCondition,
  otherUsedRoles,
} from "../../lib/rules/conditions";
import { usableRoles, type RoleRegistry } from "../../lib/types/registry";
import type { RuleCondition } from "../../lib/types/rule";
import { ConditionRow } from "./shared";

/** The exception editor's label conditions: one row each, and the next appears once all have a label. */
export const ConditionsSection = ({
  registry,
  conditions,
  setConditions,
  onClose,
}: {
  registry: RoleRegistry;
  conditions: RuleCondition[];
  setConditions: React.Dispatch<React.SetStateAction<RuleCondition[]>>;
  /** Closes the editor, before the Settings link leaves the screen. */
  onClose: () => void;
}) => {
  const navigate = useNavigate();
  return (
    <Flex flexDirection="column" gap={8}>
      {usableRoles(registry?.roles ?? []).length === 0 && (
        <Flex alignItems="center" gap={12} flexFlow="wrap">
          <Paragraph>
            No labels are set up, so there is nothing to match on. Map and save
            your labels in Settings first.
          </Paragraph>
          <Button
            variant="accent"
            color="primary"
            onClick={() => {
              onClose();
              navigate("/settings");
            }}
          >
            Go to Settings
          </Button>
        </Flex>
      )}
      {conditions.map((c, i) => (
        <ConditionRow
          key={i}
          registry={registry}
          condition={c}
          otherUsedRoles={otherUsedRoles(conditions, i)}
          onChange={(next) =>
            setConditions((prev) =>
              prev.map((x, idx) => (idx === i ? next : x)),
            )
          }
          onRemove={() =>
            setConditions((prev) => prev.filter((_, idx) => idx !== i))
          }
        />
      ))}
      {canAddCondition(conditions, registry.maxConditionsPerRule) && (
        <Flex>
          <Button
            variant="emphasized"
            onClick={() => setConditions((prev) => [...prev, emptyCondition()])}
          >
            + Add another condition
          </Button>
        </Flex>
      )}
    </Flex>
  );
};
