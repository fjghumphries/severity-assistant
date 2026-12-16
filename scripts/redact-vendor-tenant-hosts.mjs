// Fails a release that would ship a tenant hostname we have not reviewed.
//
// @dynatrace/strato-components' HelpMenu.js (as of 3.13.2) hardcodes a "playground" link to
// wkf10640.apps.dynatrace.com inside a `case "playground":` branch. This app's Header.tsx never
// passes a HelpMenu (or Menus) child to AppHeader, so that branch can never run -- but AppHeader
// statically `require()`s HelpMenu.js to recognise the slot, so the whole file's text, hardcoded
// string included, still ends up in the built bundle regardless. Confirmed by inspecting
// node_modules/@dynatrace/strato-components/layouts/help-menu/HelpMenu.js (2026-12-16).
// wkf10640 is Dynatrace's own public Playground tenant, so this one is fine to ship as is.
//
// Run after `npm run build`, before packaging: anything host-shaped that is NOT the placeholder
// or an explicitly reviewed entry below fails the release, so a real tenant never ships by
// accident.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const PLACEHOLDER = "your-environment-id.apps.dynatrace.com";
// Reviewed and known safe to ship. Add an entry only with a comment explaining why, as above.
const ALLOWED_HOSTS = new Set([PLACEHOLDER, "wkf10640.apps.dynatrace.com"]);
const HOST_PATTERN = /[a-z0-9-]+\.(?:sprint\.)?apps\.dynatrace(?:labs)?\.com/gi;

const files = walk("dist").filter((f) => /\.(js|mjs|css|html)$/.test(f));

const unexpected = new Set();
for (const file of files) {
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(HOST_PATTERN)) {
    const host = match[0].toLowerCase();
    if (!ALLOWED_HOSTS.has(host)) unexpected.add(host);
  }
}
if (unexpected.size > 0) {
  console.error(
    `Tenant hostname(s) in the build that are not on the reviewed allowlist: ${[...unexpected].join(", ")}\n` +
      `If this is a new, reviewed vendor case like the one above, add it to ALLOWED_HOSTS in this\n` +
      `script with a comment explaining why. If it traces back to our own source or config, fix that\n` +
      `instead -- it means a real tenant is about to ship.`,
  );
  process.exit(1);
}
console.log("OK: only reviewed tenant hostnames (if any) are present in dist/.");
