import React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import { Flex } from "@dynatrace/strato-components/layouts";
import { Button } from "@dynatrace/strato-components/buttons";

import { needsSetup } from "../lib/config/firstRun";
import { useSharedRegistry } from "../lib/config/ProfileContext";
import { Notice } from "./Notice";

/** Shown on every screen while no label is usable, so skipping setup is safe: it says what is
 * missing and how to finish, and goes away by itself once labels are saved. Derived from stored
 * data, not from a "setup finished" flag, so partial setups and returning later both work. */
export const SetupBanner = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { registry } = useSharedRegistry();
  if (pathname.startsWith("/setup") || !needsSetup(registry)) return null;
  return (
    <Flex paddingX={32} paddingTop={16}>
      <Notice
        tone="primary"
        title="Setup is not finished"
        action={
          <Button
            variant="emphasized"
            color="primary"
            onClick={() => navigate("/setup")}
          >
            Finish setup
          </Button>
        }
      >
        Rules cannot match on labels until you say which fields hold them. It
        takes a minute.
      </Notice>
    </Flex>
  );
};
