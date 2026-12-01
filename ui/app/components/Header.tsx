import React from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { AppHeader } from "@dynatrace/strato-components/layouts";
import { getEnvironmentUrl } from "@dynatrace-sdk/app-environment";

import { APP_VERSION } from "../lib/appInfo";
import { buildIssueUrl } from "../lib/feedback/issueLink";
import { STEPS } from "./steps";

/** Davis-events OpenPipeline pages in the tenant's Settings app (paths confirmed on a test tenant). */
const SETTINGS_PATH =
  "/ui/apps/dynatrace.settings/settings/openpipeline-davis-events";

/** Built from the environment's own URL so it is correct on any tenant, also from the dev server. */
function settingsLink(page: "dynamic-routes" | "pipelines"): string {
  try {
    return `${getEnvironmentUrl().replace(/\/$/, "")}${SETTINGS_PATH}/${page}`;
  } catch {
    return "";
  }
}

const TABS = [
  ...STEPS.map((s) => ({ title: s.title, path: s.path })),
  { title: "Settings", path: "/settings" },
  { title: "Help", path: "/help" },
];

/**
 * The app's navigation, in Strato's own header: the sections as tabs, and the actions that apply
 * everywhere (new profile, feedback, shortcuts into the tenant's OpenPipeline settings) on the right.
 * Which profile you are working on is chosen in the list on the left of the screens that need one.
 */
export const Header = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const routing = settingsLink("dynamic-routes");
  const pipelines = settingsLink("pipelines");

  return (
    <AppHeader>
      <AppHeader.Navigation>
        <AppHeader.Logo as={Link} to="/" />
        {TABS.map((t) => (
          <AppHeader.NavigationItem
            key={t.path}
            as={Link}
            to={t.path}
            isSelected={pathname.startsWith(t.path)}
          >
            {t.title}
          </AppHeader.NavigationItem>
        ))}
      </AppHeader.Navigation>
      <AppHeader.ActionItems>
        <AppHeader.ActionButton
          pin
          onClick={() =>
            navigate("/profiles", { state: { addProfile: Date.now() } })
          }
        >
          + New profile
        </AppHeader.ActionButton>
        {(["bug", "feedback"] as const).map((kind) => (
          <AppHeader.ActionButton
            key={kind}
            as="a"
            target="_blank"
            rel="noreferrer"
            href={buildIssueUrl(kind, {
              version: APP_VERSION,
              screen: pathname,
              userAgent: navigator.userAgent,
            })}
          >
            {kind === "bug" ? "Report a bug" : "Give feedback"}
          </AppHeader.ActionButton>
        ))}
        {routing && (
          <AppHeader.ActionButton
            as="a"
            target="_blank"
            rel="noreferrer"
            href={routing}
          >
            OpenPipeline routing
          </AppHeader.ActionButton>
        )}
        {pipelines && (
          <AppHeader.ActionButton
            as="a"
            target="_blank"
            rel="noreferrer"
            href={pipelines}
          >
            OpenPipeline pipelines
          </AppHeader.ActionButton>
        )}
      </AppHeader.ActionItems>
    </AppHeader>
  );
};
