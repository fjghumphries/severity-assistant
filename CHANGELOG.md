# Changelog

Newest first. Release notes with the downloads are on the
[Releases page](https://github.com/fjghumphries/severity-assistant/releases).

### 0.3.4 (2026-12-23)

**Fixed**
- **Impact simulation compared label values case-sensitively.** The pipeline matches them ignoring case, so a rule on "Payments" counted events tagged "payments" as not matching in the simulation and in Explain. Both now match as the pipeline does.
- **Large tenants: lists were cut at the first page.** Reading pipelines, routes and anomaly detectors now follows the platform's paging, so a tenant with more than one page of them no longer shows items missing.

**Changed**
- **Tidier internals, no change in what the app does.** One shared source for processor names, severity levels and error text; one read of rules and tenant state shared by the screens; the Profiles, Results, Help and Pipeline screens split into smaller parts; dead code removed. The generated pipeline is identical to 0.3.3 (checked on six rule sets).
- **Built with Dynatrace App Toolkit 1.24.0** (was 1.17.0).
- **Documentation corrected:** the contributor and agent guides no longer describe the starter template (removed scripts, a sample page structure), and the Node.js note says which versions the toolkit supports.

### 0.3.3 (2026-12-16)

**Added**
- **Quickstart looks at this profile's own history.** It reads only the events the profile's matcher takes (for the catch-all: the events no other profile's matcher takes), over a period you choose: 7 days by default, up to 30. Nothing is read until you select Run, with a note that a longer period reads more events.
- **Visual refresh (branch `visual-refresh`, tag `pre-visual-refresh` marks the state before).** The All profiles banner carries a five-diamond severity motif (the same shape the Problems app uses); cards that need attention get a coloured left edge, cards that don't get a plain neutral one; the Edit button in the All rules table is lighter; the profile list shows each profile's rule count.
- **Room in this profile.** The Pipeline screen shows how full the two platform budgets are: the 100 KB of lookup data shared by fixed-severity rules (with the rule count, the average size and roughly how many more fit) and the 1,000 processors. From 60% of the lookup budget it names the longest event names and detector ids, since those decide how many rules fit, and suggests a Starts with rule or a detector rule. The Profiles table has a "Room used" column with the fuller of the two budgets per profile. The Help page now explains how many rules fit.

- **Order your profiles.** The Profiles table has an Order column with up and down arrows. The route list follows it: a new route goes in its place, and "Apply order..." fixes the order of existing routes by moving only this app's routes into the places they already hold. A notice flags a route order that differs from the profile order.
- **Overlap warnings.** Profiles shows which pairs of matchers may take the same events and which profile wins, and says when a profile gets nothing because a higher one takes everything it matches.
- **Duplicate a profile.** Copies a profile's rules, exceptions, fallback severity and security context under a new name and a new matcher. The copy is not deployed and has no route until you publish and enable it.
- **Off / Live switch.** The Pipeline route card and a new Route column on Profiles show whether a profile's route is Live or Off. Flipping it asks first, shows the resulting route order and warnings, and the switch only moves when the tenant says it moved.
- **Warning for a detector that is switched off.** Rules on an anomaly detector that is off are flagged on Rules (chip and notice), in the editor and before publishing.
- **Warning for a live route with no rules.** The Pipeline screen and the Profiles "Main issue" column say a route is live but the profile has no rules.
- **Discovery and coverage include labels you added yourself,** not only the four built-in ones.

**Changed**
- **Severity pills use one hue per level, hot to cool,** instead of shades of red: Critical stays red, Major is orange, Minor is yellow, Warning is blue, Information is grey. Only Critical is still red, so a list of rules is not a wall of red; every pill uses the same tint/border recipe so the levels stay visually consistent.
- **Severity names follow the Problems app.** Level 5 is called Information (it was Informational).
- **Remove and reset lists profiles in a table** with a name filter and paging (10 per page), so it stays usable with many profiles.
- **Profiles shows the tenant limit.** A warning on the Profiles screen says a Dynatrace tenant is limited to 100 profiles and how many you have; **New profile** is switched off at 100.
- **Setup explains itself and lets you shape your labels.** The Welcome step now says what Setup is for (labels and your first profile), what a label is, that nothing in the tenant changes until you publish and turn the route on, and that all of it can be changed later, including deleting the profile you create. The Labels step can rename, remove and add labels, as Settings already could.
- **Shorter confirmation dialogs.** Turning a route off or on, deleting rules or a profile, resetting the app and uninstalling now say what happens in a sentence or two instead of a step-by-step list.
- **The Quickstart button stands out** on Rules, so it reads as the recommended way to start a profile's rules rather than one option among three.

**Fixed**
- **Help and README said Warning and Information never show as problem severities.** They do: alert events at severity 4 or 5 open problems (tested on a sprint tenant). Only events of the Warning *type* open nothing on their own.
- **"+ Exception" on a detector row could open on Event name.** The row's target is now fixed while the dialog is open, and "Add exception" at the top starts on the type you used last.
- **Discovery read the four built-in labels from fixed fields even after you remapped them in Settings.** It now follows the mapping.
- **Setup would not save when a label was switched off.** The step says "leave a field empty to switch a label off", but saving refused any label without a field. Only labels that are switched on now need a field and a name.
- **A user without permission saw "Not deployed" for pipelines others had deployed.** The Settings API answers a missing read grant with an empty list, and the app took that as "nothing deployed" (then offered to create it, and the write failed with "Schema validation failed"). The app now asks the platform what the user may do with the pipeline and routing settings. Without read access, Profiles, the profile list and the top status say **No access**, and Pipeline explains what is missing instead of guessing. With read but not write access, Pipeline shows the real state with a note and its publish, route, restore and uninstall actions switched off.

### 0.3.2 (2026-12-02)

**Fixed**
- **"Could not read routing: found 0" on a tenant that never saved a route.** The app now creates the routing settings object the first time a route is enabled, instead of failing.
- **Suggested by-value patterns read nothing when the description starts with the label** (e.g. "The error rate increased to 1.94 %"): a plain `DATA` in front needs at least one character before the label. Suggestions now use `DATA?`, and the pattern test says so when it sees this. Patterns already saved with `DATA` keep the problem until edited. The by-value editor is one block instead of two more steps.
- Rules: the Browse events dialog lost its explanatory paragraphs. Patterns are one line each (name, count, example on hover) and the list says "N names, last 2 hours" once.
- Rules: the rule and exception editor is one plain form instead of expanding steps: "Applies to" (from a row's + Exception, the event or detector is a fixed line with Change), "Only when the event has" (exceptions), and a highlighted "Then set severity to" block.
- Rules: **+ Exception** is now a button on every rule row, always visible, instead of hidden in the three-dots menu (which keeps only Delete rule). It starts the exception already on that row's event or detector.
- Rules: switching a rule on or off, moving or deleting no longer blanks and redraws the whole table; the list stays on screen while the change saves.
- **A banner about "the pipeline" appeared on the Profiles screen without saying which profile.** It described whichever profile was selected elsewhere in the app. The Profiles screen no longer shows it (the table already gives every profile's status), and on Settings and Help the banner now starts with the profile's name.
- The **Main issue** text in the Profiles table wraps instead of being cut off.
- **The Quickstart's detector row was unreadable**: a long example line pushed its chips and the severity picker out of the cell. The name and the kind chips are on separate lines now, and the example names are in a hover tooltip.

### 0.3.1 (2026-12-01)

**Added**
- **Quickstart for a profile's first rules.** On Rules, **Quickstart...** (also offered when a profile has no rules) lists the anomaly detectors and event names seen in the last 2 hours, with their volume and the severity they arrive with. Names with shared wording are grouped into one starts-with row, and a detector's events are one row. Choose a fixed severity per row (or "same as it arrives", or apply one to everything shown), review, and create the rules in one confirmed save. Targets that already have a rule are marked and not created twice. Problem updates and annotations (event types `PROBLEM_UPDATE` and `CUSTOM_ANNOTATION`) are hidden unless you switch them on, and events of a deleted or unreadable detector are listed by name instead of as a detector that would match nothing. Exceptions and by-value rules are added afterwards in the normal editor.
- **Match event names as patterns.** The event name in the rule editor now has a match type: **Is exactly**, **Starts with** or **Contains**, for names that carry a host ("CPU Custom Alert detected on tomcat-frontend01 ..."): one rule instead of one per host. A fixed-severity rule on a pattern gets a processor of its own; an exact name still beats every pattern, and between patterns the longer one wins. Patterns ignore case and need at least 3 characters. The field shows how many of the names seen in the last 2 hours a pattern matches, and **Browse events** groups repeated wording into suggested patterns (**Use as pattern**). Verified on a tenant: the whole pipeline passes validation and the processors give the expected severities on sample events.
- **"Match on the detector" offer.** Event discovery now also records the anomaly detector behind each event name. When every event a pattern matches comes from one detector, the editor and the Browse dialog offer to match on that detector instead, which does not depend on the wording.
- Rules with a pattern show a **Pattern** badge and their name as `text*` or `*text*` in the Rules and All rules tables.

**Changed**
- **Explain an event moved to Validate and shows the events.** It lists the events seen in the last 2 hours (name, detector, labels, how many), what each arrives as, the severity your rules would give it, and what decides that, filterable. "Describe an event yourself" opens the old form for an event that has not occurred yet. The result text is shorter: a by-value rule is one short note instead of a paragraph.

**Fixed**
- **Editing a rule and choosing another target kept its old name.** A rule named automatically ("Detector: CPU Custom", or the event name) now takes the new target's name when you change the target, instead of showing the old one in lists and in Explain. A name you typed yourself is kept.
- **A rule whose anomaly detector was deleted no longer shows a 143-character id.** It shows "(detector not found)" with a red **Detector not found** badge on its row, a warning on Rules and on Pipeline before you publish (those rules match nothing), and a note in the editor asking you to choose the detector it should use now. If the detectors cannot be read at all (for example a policy without the detector read grant) nothing is marked stale; Rules says so instead.

**Documentation**
- README, Help and the docs cover event-name patterns (D26), the Quickstart, the stale-detector warnings, Explain on Validate, and the permissions and first-profile changes.

### 0.3.0 (2026-12-01)

**Changed**
- **Setup creates your first profile.** The third step is now "Your first profile": a name (for example Payments), then which events it matches (a label value, a custom matcher, or the catch-all). Nothing is called "Default" for new installs. It starts on a safe opt-in matcher until you choose, and nothing reaches an event until you publish and enable the route. Existing installs keep their first profile, still named Default until you rename it.
- **No special Default profile, and a single catch-all instead.** The first profile ("Default") is now an ordinary profile: it can be renamed and removed (never the last one left). One profile can be marked the **catch-all** ("take every event no other profile takes") in its Edit dialog or when creating one. There is only ever one (a single stored field), its matcher is always "every event", and its route is always placed after the app's other routes, so a specific profile always wins. If another app route ends up below it, Pipeline says so and offers **Move to last**. A new route for a specific profile still goes first. The Settings "Default profile" section is hidden once that profile is removed.
- **The first profile's settings moved from Settings to its Edit dialog on the Profiles screen** (matcher, fallback severity, security context), the same dialog every profile uses. Settings keeps only what is shared: the label mapping, export and import, and remove and reset. Saving Settings can no longer overwrite them.
- **A profile with no rules that was never deployed is no longer flagged "needs attention"**; it shows "No rules yet" until there is something to publish.
- **"Takes" is now "Matches"** in the Profiles table, its filter and the banner.
- **The banner above Rules, Pipeline and Validate is bigger and more useful:** tinted in the profile's colour with a thick edge, the profile name, what it matches in plain words, its rules, pipeline and route status, and the next step as a button (for example "Review and deploy"). "All profiles" is now a button in it.
- **"Takes" in plain English:** the Profiles table and the banner show the matcher in words (for example "Business Unit is trading"), and the pipeline id under the profile name is gone.

**Documentation**
- README, Help and the docs describe the first profile as an ordinary profile, the catch-all, the Setup step that creates the first profile, and the new profile banner.

**Fixed**
- **Removing a profile now deletes at once.** It used to take the profile out of the table only, and its rules, pipeline and route stayed until you also clicked Save profiles, so it looked removed when it was not. Now the rules, pipeline and route are deleted right away. You type the profile's name to confirm, and a backup option (ticked by default) downloads the profile's rules and settings, and its pipeline if deployed, first. If the pipeline cannot be uninstalled, nothing is removed.
- **Validate looked empty when All profiles was selected.** Its scope was chosen once, when the page opened, so changing the profile list on the left afterwards left it filtering to a single profile's pipeline. It now follows the list: All profiles means every pipeline, a profile means that profile's (you can still switch by hand until the list changes again).

### 0.2.9 (2026-12-01)

**Fixed**
- **The "Working with many profiles" Help question was never shown** (its topic was missing from the list, since 0.2.8). It appears now.

**Documentation**
- Help has new questions on creating a rule or an exception, and on what the severity levels mean; the answers on saving versus publishing and on undoing a publish describe the new Pipeline steps.
- **Permissions corrected in the README and Help.** The example IAM policy limited `settings:objects:read` to the two OpenPipeline schemas, which also blocked reading anomaly detectors (`builtin:davis.anomaly-detectors`): the detector picker came up empty. It now has a separate read-only statement for them, lists the exact eight scopes the app requests, and names what the app itself does not need (`openpipeline:configurations:*`, `settings:schemas:read`, `davis:analyzers:read`, `storage:files:*`). The policy adds read-only `settings:schemas:read` and `openpipeline:configurations:read` for people who review the generated pipeline and route in Settings, and a view-only variant. New Help question "What permissions do people need?".

**Removed**
- **Observe mode.** The per-profile switch that wrote `sa.proposed_severity` instead of `event.severity` is gone, together with its warnings, the Observe filter and tab on Profiles and the Results handling. A profile that was in observe mode writes `event.severity` the next time it is published, and a pipeline already deployed keeps recording `sa.proposed_severity` until then. To try rules on real traffic, give a profile a narrow matcher.

**Changed**
- **Results is now called Validate** (the page address is unchanged).
- **Severity by value reads whole numbers.** Suggested patterns and the Help example use `INT:sa_v` instead of `DOUBLE`: a value such as 75.18 is read as 75.
- **Backup / Restore** replaces "Backup, restore and technical details", and after a successful publish a button downloads a backup of the pipeline that is now live.
- **Severity names follow Dynatrace's standard:** 1 Critical, 2 Major, 3 Minor, 4 Warning, 5 Informational (the app said High, Medium, Low and Info). Help now notes that problems show only severities 1 to 3 and never decrease.
- **Severity chips carry the filled diamond the Problems app uses**, one colour per level, so severity does not rely on colour alone.
- Profile statuses in the profile list and on the Profiles tab refresh after you publish, route, restore or uninstall, so warnings no longer linger until a manual refresh. The status marks in the profile list are larger icons: Strato's warning and critical icons, a green tick for live and a neutral dot for deployed.
- **New profile** in the header is highlighted with a plus icon. Buttons on the Rules screen use the default style instead of the dark one.
- **By-value levels are coloured chips** in the Severity column and above the editor's value inputs, like fixed severities.
- **A calmer rule editor.** "Match on" and "Severity: Fixed / From a number in the event" are segmented controls; the number-reading setup is two steps (find the number, then set the bounds), with the pattern and its test behind a "Pattern and test" button unless you write your own; the four bounds sit in one row with their severity marks; the name field moved to the bottom.
- **Explain an event is always visible on Rules**, restyled as a panel with the result beside the inputs. "...or pick one seen in the last 2 hours" is now "Browse recent".
- **Page headers are compact:** a smaller title, the screen's description behind an info icon, tighter page spacing.
- **Native look across the app.** Pipeline is three numbered steps (Publish, Send events to it, Check the result), always open, with Backup / Restore and Uninstall tucked under one Maintenance row. The rule editor is a numbered, step-by-step flow with Next. Setup uses the same numbered steps. Settings and Help have a left list of sections with one on the right. Validate's scope is a segmented control. Content is left-aligned instead of centred.
- **By-value rules show their bounds in the Severity column:** a diamond, the severity name and the value for each level that is set (for example Critical >= 70, Major >= 50), instead of one line of text.
- **Rules rows have one main button and a "more" menu** (Add exception, Delete rule) instead of three buttons. The coverage tiles became one line of text, and the stat cards use Strato headings instead of fixed pixel sizes.
- **The strip above Rules, Pipeline and Validate is the one place that says "Changes not deployed"**: its chip leads to Pipeline, and the duplicate yellow banner is gone there. "All profiles" moved into the title row.
- **New profile** now lives on the Profiles screen only (it was also in the header).
- After saving an exception, its event or detector row stays open.
- **The "Go to Rules / Pipeline / Validate / Profiles" buttons in page headers are gone:** the tabs at the top already say where to go. Banners that point at a specific unfinished step keep their buttons.
- **"Changes not deployed" is shown per profile.** A profile that is live but whose rules changed since it was published no longer shows a green tick: the profile list and the Profiles table compare each deployed pipeline with what its current rules would produce (a new status and filter option, counted under Needs attention).
- **Publishing is one click when the route is off.** The change list is already on screen, so "Publish changes" writes the pipeline directly; the extra "Confirm write" step stays only when the route is live, because events change at once.

### 0.2.8 (2026-12-01)

**Added**
- **Built for many profiles.** The Profiles tab has a filter bar (search, status, mode, who takes events, has rules), status tabs with counts, a "Main issue" column and paging. The profile selector has search and a "Recent" group, and an **All profiles** entry. On Rules, All profiles is a read-only table of every rule across profiles with filters (profile, kind, target, severity, label value, on/off) and "Edit in <profile>". A profile whose rules could not be read is reported as such instead of "0 rules".
- **Results: "How severities change".** A Sankey diagram from the severity events arrived with, through what decided (rule, exception, no rule matched), to the severity they ended up with. It needs no extra query. It uses an unstable Strato chart, isolated so a platform change cannot break the rest of the screen.
- Headline KPI cards on Results.

**Changed**
- **New layout.** Navigation moved from the left rail to tabs in the app header. Rules, Pipeline and Results get a left profile list with a status dot per profile. Pipeline asks for a profile when All profiles is selected.
- Notices share one component; "Explain this event" is a collapsible card on Rules.

### 0.2.7 (2026-11-19)

**Changed**
- **Guidance for threshold monitoring with your own anomaly detectors is corrected.** The Help page, the rule editor's warning and the README now recommend the `{severity}` placeholder in the event description and say not to add computed fields (such as `fieldsAdd max_cpu = arrayMax(...)`) to the query, because a changing value in the query result makes Dynatrace open a new alert and problem every time it changes. They also say that the placeholder keeps the value that opened the alert and does not follow an escalation, while events Dynatrace Intelligence writes itself do update. New Help question: "How do I configure an anomaly detector to use threshold monitoring?" The rule editor shows a short warning that links to the setup notes when a by-value rule targets an anomaly detector.

### 0.2.6 (2026-11-18)

**Added**
- **Test a by-value pattern on a real description.** Under the pattern, the editor now runs it on a sample (the latest event of the rule's detector or event name, a pasted description, or the one from a suggestion or preset) and shows what it reads, for example "Reads 75.18". A pattern that reads nothing, such as one missing the space inside the quotes, can no longer be saved: the editor says why and what to change. Without a sample the pattern is simply untested.
- **"Route out of date".** If a profile's matcher is changed after its route was written, the route keeps taking the old matcher's events. The app now compares them and shows "Route out of date" on the Pipeline screen, the Profiles table, the top bar and a banner, with an "Update route" button on the Route card.
- **Removing a profile can uninstall its pipeline in the same step** (ticked by default), instead of sending you elsewhere first.
- **Uninstall is on the Pipeline screen,** next to the pipeline, for the selected profile. Settings keeps "Delete all rules" and the full reset.

**Changed**
- **The "Suggest from recent events" dialog is readable.** Suggestions are short patterns anchored on the label before the number (for example `DATA ' Value: 'DOUBLE:sa_v`), one for each number in the description, with what each one reads and a wrapped layout instead of a truncated table.
- The app says "Dynatrace events" and "Dynatrace Intelligence" instead of "Davis" in its own text.

### 0.2.5 (2026-11-17)

Covers everything since 0.2.0. The intermediate 0.2.1 to 0.2.4 releases of the same day were folded into this one.

**When upgrading, publish each profile again.** `event.severity` is now written as a number (see Fixed); the pipeline already deployed still writes text until it is published again, and only events processed afterwards carry the number.

**Added**
- **Setup notes for custom anomaly detectors.** Events from a custom detector (type `CUSTOM_ALERT`) are not merged into problems by default, so each new value opens a new problem. The threshold editor warns about it and links (in a new tab) to a Help section with a five-step worked example: reduce the series to one number in the query, put it in the event description, allow merging with `dt.davis.is_merging_allowed = true`, write the rule, check the result.
- **Optional bounds for severity by value.** Fill in only the severities you want, for example just Critical at 70; everything below keeps the rule's other severity or the profile's fallback. Fill in all four to keep the earlier behaviour (below the lowest value is Informational). Existing rules are unchanged.
- **Feedback links.** "Report a bug" and "Give feedback" in the top strip open a pre-filled GitHub issue (app version, screen and browser only; no tenant data).
- **The profile is always visible.** The top strip stays at the top while you scroll and is tinted in the profile's own colour.
- **Labels explained** in Setup and Settings, with a Save button on the "Not saved yet" notice.
- **Reset the app can also remove the pipelines and routes** it deployed (ticked by default), so it returns to a fresh install. The dialog lists what is deleted and what is never touched.
- **Upgrades that only reword descriptions no longer look like pending work.** When the only difference between the deployed pipeline and what the app would build is processor descriptions, the Pipeline screen and top bar say "Up to date (wording differs)" and explain it.

**Changed**
- **Simpler wording.** The per-event "system-wide default" is now simply a **rule**, with exceptions refining it ("+ Add rule", "Set severity"). The profile option for events no rule covers reads "Set a severity for them".
- **Severity from a number is clearer.** The editor says the number is read from `event.description` and shows a worked pattern.

**Fixed**
- **`event.severity` is written as a number.** It was written as text (`"4"`), and Dynatrace does not pass a text severity on to problems: on a test tenant none of the problems carried a severity. The number is written in live mode, in the fixed severity for events no rule covers, and in observe mode (`sa.proposed_severity`). Events set to "Leave severity untouched" keep their own value.
- Event names and label values containing `|` are no longer rejected (a check left over from an old key scheme).
- A rule with a fixed severity can no longer be saved with "contains" matching, which used to compile as an exact match without saying so. Use "is exactly", or make it an exception, which supports "contains".
- A new install lands on Setup even when the browser remembers an earlier install, and the "changes not active" banner no longer sits on top of "Setup is not finished".
- A registry emptied by a reset that could not delete no longer loses its route matcher and roles.
- Opening a link to a Help page in a new tab no longer redirects to Profiles.

### 0.2.0 (2026-11-10)

**Added**
- **Setup wizard and Help.** A skippable, re-runnable first-run setup (labels, which events the app
  takes, what happens to unmatched events) and a "Finish setup" banner while no label is usable. The old
  Getting started page is now Help, with the diagrams and limits collapsed.
- **Explain this event.** Pick an event and label values from dropdowns and see which rule wins and why.
- **Observe mode** (per profile). Records `sa.proposed_severity` and leaves `event.severity` alone; the
  Results screen reads the proposals. Meant for a profile's first go-live.
- **Rules export and import.** Versioned JSON for labels, profiles and rules, with a validated preview
  and merge or replace. Importing never publishes by itself.
- **Label-change safety.** Changing or removing a label lists the rules it would invalidate.
- **Fill rate for any mapped field** in Settings, not only the four built-in labels.
- A warning in the top bar when a profile takes every event.
- Docs: the README now says what the app changes in your tenant, its support status, prerequisites, an
  example IAM policy, query cost and a verification query. The Help page groups its questions by topic
  with a filter, documents the new features, and no longer carries the pitch.

**Changed**
- **Safer default routing.** New installs take only events carrying `sa.optin = true` instead of every
  event. "All events" is a deliberate choice that needs a tick. Existing installs keep their
  saved matcher.
- The exception dialog starts with one condition; the publish confirmation lists one change per line;
  clearer wording throughout (Publish changes, Which events does this take?). The backup, restore and
  technical details section on the Pipeline screen is easier to find.
- Label ordering buttons removed (the order never affected which rule wins).

**Fixed**
- Max conditions per rule is now derived from the labels and capped at four, the number a rule can
  store. Values above four were silently truncated before.

### 0.1.0 (2026-11-06)

First packaged release (pre-release). Rules in business terms (defaults plus ordered, label-based
exceptions), profiles with their own pipeline and route, a rule-level diff before publishing, route
control, optional backups and restore, the Results screen, impact simulation and uninstall.
