import React from "react";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Paragraph, Text } from "@dynatrace/strato-components/typography";
import { Button } from "@dynatrace/strato-components/buttons";
import { Checkbox, TextInput } from "@dynatrace/strato-components/forms";
import { Modal } from "@dynatrace/strato-components/overlays";

import { DEFAULT_PROFILE_ID } from "../../lib/config/profiles";
import type { Profile, RoleRegistry } from "../../lib/types/registry";
import { ProfileEditor } from "./ProfileEditor";
import type { FirstFields, Row } from "./profileRows";

interface EditProfileDialogProps {
  /** The row being edited; null keeps the dialog closed. */
  row: Row | null;
  /** The drafted profile behind `row` (null for the first profile, which is the registry's own fields). */
  profile: Profile | null;
  registry: RoleRegistry;
  /** The drafted catch-all, and the draft behind it (undefined = unchanged). */
  catchAll: string | null;
  catchAllDraft: string | null | undefined;
  /** Name of the profile that is the catch-all now, when it is another one. */
  catchAllName: string | undefined;
  defaultName: string;
  firstFields: FirstFields | null;
  onCatchAllDraft: (value: string | null | undefined) => void;
  onDefaultName: (name: string) => void;
  onFirstFields: (fields: FirstFields) => void;
  onUpdate: (id: string, patch: Partial<Profile>) => void;
  onClose: () => void;
}

/** The edit modal of the Profiles table. Nothing is stored until Save profiles. */
export const EditProfileDialog = ({
  row,
  profile,
  registry,
  catchAll,
  catchAllDraft,
  catchAllName,
  defaultName,
  firstFields,
  onCatchAllDraft,
  onDefaultName,
  onFirstFields,
  onUpdate,
  onClose,
}: EditProfileDialogProps) => (
  <Modal
    title={`Edit profile "${row?.name ?? ""}"`}
    show={row !== null}
    size="large"
    onDismiss={onClose}
    footer={
      <Flex alignItems="center" gap={12}>
        <Text>Not saved yet: use Save profiles afterwards.</Text>
        <Button variant="accent" color="primary" onClick={onClose}>
          Done
        </Button>
      </Flex>
    }
  >
    {row && (
      <Flex flexDirection="column" gap={12}>
        <Flex flexDirection="column" gap={2} style={{ maxWidth: 360 }}>
          <Paragraph>Name</Paragraph>
          <TextInput
            value={row.name}
            onChange={(value) =>
              row.isDefault
                ? onDefaultName(value)
                : onUpdate(row.id, { name: value })
            }
          />
        </Flex>
        <Flex flexDirection="column" gap={4}>
          <Checkbox
            value={catchAll === row.id}
            onChange={(checked) =>
              onCatchAllDraft(
                checked ? row.id : catchAll === row.id ? null : catchAllDraft,
              )
            }
          >
            Catch-all: take every event no other profile takes
          </Checkbox>
          <Text>
            A catch-all is always placed after the other profiles, so a specific
            profile always wins. There can be only one
            {catchAll !== null && catchAll !== row.id
              ? `: ticking this moves it from "${catchAllName ?? "another profile"}".`
              : "."}
          </Text>
        </Flex>
        {row.isDefault
          ? firstFields && (
              <ProfileEditor
                profile={{
                  id: DEFAULT_PROFILE_ID,
                  name: defaultName,
                  pipelineCustomId: registry.pipelineCustomId,
                  ...firstFields,
                }}
                hideMatcher={catchAll === DEFAULT_PROFILE_ID}
                onChange={(patch) =>
                  onFirstFields({
                    routeMatcher:
                      patch.routeMatcher ?? firstFields.routeMatcher,
                    defaultSeverity:
                      patch.defaultSeverity ?? firstFields.defaultSeverity,
                    securityContext:
                      patch.securityContext ?? firstFields.securityContext,
                  })
                }
              />
            )
          : profile && (
              <ProfileEditor
                profile={profile}
                hideMatcher={catchAll === profile.id}
                onChange={(patch) => onUpdate(profile.id, patch)}
              />
            )}
        <Text>
          Pipeline: {row.pipelineCustomId}. Changes are stored when you click
          Save profiles.
        </Text>
      </Flex>
    )}
  </Modal>
);
