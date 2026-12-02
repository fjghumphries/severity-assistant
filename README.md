# Severity Assistant

A Dynatrace app for setting **`event.severity`** on Dynatrace events from rules written in business terms.
You say how severe an event is, optionally depending on labels such as business unit, application, tier
or team; the app generates and maintains the OpenPipeline pipeline for Dynatrace events that applies the rules.

[![The Rules screen with All profiles selected: every rule and exception across profiles, with filters, and each severity as a coloured chip, fixed or by value such as Critical >= 70, Major >= 60](rules_screenshot.png)](rules_screenshot.png)

> **Field created and maintained, not a supported Dynatrace product.** Use a non-production tenant first. Questions
> and feedback go to this repository's issues.

## Why this app?

A problem takes the severity of its most severe event. When events carry no meaningful severity, the
only thing left to route on is the problem type (availability, error, resource and so on), and anything
downstream, such as a notification channel, a workflow branch or a ServiceNow priority, has little to
act on.

The severity an event arrives with is set by the detector that raised it, which does not know what the
event means for a particular application, team or environment. OpenPipeline can set it conditionally,
and that is the mechanism this app uses. As applications, teams and exceptions multiply, that logic (DQL,
lookup tables, a route) is something to maintain, and a mistake such as a wrong key, a remapped field or
a route in the wrong position raises no error. Severity Assistant keeps the policy as rules and
generates the pipeline from them:

- **Severity in business terms.** Define severity from operational context such as business unit,
  application, tier and stage, and from values found in `event.description`.
- **Threshold-aware rules.** Apply different severities at different values, with thresholds that can
  vary by business or service. Events from your own anomaly detectors need a little setup first,
  described on the Help page.
- **A generated pipeline.** It is regenerated from the rules each time, so it always matches them. It is
  an ordinary OpenPipeline pipeline you can open and read: every processor has a plain-language
  description. Changes are shown as a diff before anything is written, and processors the app does not
  own are left alone.
- **Safe to undo.** The route stays off until you enable it, a narrow matcher limits it to the events you choose, backups to your computer are optional, and uninstalling removes
  only what the app created. Other teams' routes are never edited.
- **Standard severities.** Levels follow Dynatrace's standardized event severity: 1 Critical, 2 Major,
  3 Minor, 4 Warning, 5 Informational. Problems show only 1 to 3, and a problem's severity never decreases.
- **Verifiable.** Every event the app touches records what decided its severity (`sa.source`) and what it
  arrived with (`sa.original_severity`), and "Explain an event" on the Validate screen shows which severity each recent event would get and why.

### An example

**Acme Corporation** is a multi-business company with four business units: **Retail**, **Payments**,
**Logistics** and **Corporate IT**. The same detectors fire everywhere, such as "Failure rate increase" and
"CPU saturation", and every event arrives with the severity its detector gave it. In ServiceNow, a slow HR
portal opens the same priority-1 incident as a payment outage, and the on-call teams learn to ignore them.

Acme's **Dynatrace admin team** fixes this in one place. They keep one profile per business unit, with a
rule per detector and exceptions on the `Application` and `Stage` labels. The other teams ask the admin team
for a change; the admin team edits one profile, and no other business unit is touched.

| Application (business unit) | Production | Non-production |
|---|---|---|
| **Payment Gateway** (Payments) | Failure rate >= 2% Critical, >= 1% Major | Informational |
| **Checkout** (Retail) | Failure rate >= 5% Critical, >= 2% Major | Informational |
| **Warehouse Management** (Logistics) | Failure rate >= 10% Major, >= 5% Minor (never Critical: no direct customer impact) | Informational |
| **HR Portal** (Corporate IT) | Failure rate >= 20% Minor | Informational |

A Dynatrace problem takes the severity of its most severe event, and a workflow reads it to set the
ServiceNow priority: Critical pages on-call as a P1 incident, Major opens a P2, Minor opens a P3 ticket, and
Warning and Informational open nothing. The workflow itself is not part of this app; the app's job is to make
the severity worth acting on. The same 8% failure rate opens a P2 for Warehouse Management, a P1 for Checkout,
and nothing for the HR Portal's test environment.

This separates **detection** from **severity policy**: detect the failure-rate condition once, then
decide how serious it is according to the business, the service, the environment and the measured value.

## Screenshots

**Rules for one profile, with an exception.** Each row is an event or anomaly detector with its severity; an
exception (here Stage = dev) sits underneath and overrides it for that label.

[![Rules for a profile: rows per event or detector with their severity, and one exception on Stage = dev that sets Major](screenshot-rules-exception.png)](screenshot-rules-exception.png)

**Editing a rule.** What to match, then a severity that is fixed or read from a number in the event text, with the
thresholds for each severity and a test against a real description.

[![The rule editor for a by-value rule: event name, severity from a number in the event, the pattern and its test, and thresholds for Critical and Major](screenshot-rule-editor.png)](screenshot-rule-editor.png)

**Validate.** How many events the app processed and changed, events over time by severity and by pipeline, and a flow
from the severity events arrived with, through what decided the new one, to the severity they ended with.

[![The Validate screen: counts of processed and modified events, events over time, and a flow diagram from arrived severity through rule or exception to the final severity](screenshot-validate.png)](screenshot-validate.png)

## How it works

A first visit starts a short **Setup** (which field holds each label, which events the app takes), which
you can skip and run again from Help. Then four steps:

1. **Profiles.** Each profile is an independent pipeline and route, with its own rules and its own
   matcher for the events it matches. A new install starts with one, **Default**, which is an ordinary
   profile (rename it, remove it once you have another). Add another when a team wants its own severities
   while everyone else is left alone. One profile can be the **catch-all**: it matches every event no other
   profile takes, and its route is always placed after the others, so a specific profile always wins. With many profiles, filter and page the
   list, search from the profile list, and choose **All profiles** to see every rule in one table.
2. **Rules.** The **Quickstart** lists the events and detectors seen recently so you can give each a severity in
   one pass. For each event name or anomaly detector, a **rule** sets its severity, fixed or by value.
   An event name can be matched exactly or as a pattern (starts with, contains), so names that carry a host
   need one rule, not one per host. Then add ordered **exceptions** based on labels. The last matching exception wins; the rule applies
   when none matches. A rule can read a number from `event.description` and give a severity at each
   value, and an exception can use different bounds for a tier or business unit.
3. **Pipeline.** Three numbered steps: publish (the app compiles the rules into an OpenPipeline pipeline for
   Dynatrace events, shows a diff against what is live and writes it), route (events start using it), and
   check the result. Backup, restore and uninstall sit under Maintenance.
4. **Validate.** The Validate screen shows which severities events actually received, and a diagram of how severities change: from what events arrived with, through what
   decided, to what they ended up with. **Explain an event** lists the events seen recently with the severity
   your rules would give each one, and what decides it.

Rules and the label mapping live in the app's own state, not in a Grail lookup table. The pipeline is a
*compiled artifact*, regenerated from them. Each processor carries a plain-language description in
OpenPipeline, for example:

> Severity Assistant: exception #2 - set severity from a number in the event description (>=2 -> 1,
> below that, no severity from this rule) for events named "Failure rate increase" when Business Unit =
> Payments

### Severity by value and your own anomaly detectors

A rule can read a number from `event.description`. Events that Dynatrace Intelligence writes itself, such as
the failure rate of a service, update their description as the problem develops, so a rule follows them with
no setup. Your own anomaly detectors (custom alerts) need two things:

- **Put the value in the description with the `{severity}` placeholder**, for example
  `Triggering Value: {severity}`. It holds the metric value that opened the alert and does **not** change if
  the alert escalates. For a severity that follows an escalation, use one detector per level.
- **Do not add scalar fields to the detector's query** to get the number into the text, for example
  `fieldsAdd max_cpu = arrayMax(cpu_usage)`. It works, but a changing value in the query result counts as a new
  timeseries, so Dynatrace opens a new alert, and with it a new problem, every time the value changes (see
  the [DQL best practices for custom alerts](https://docs.dynatrace.com/docs/dynatrace-intelligence/anomaly-detection/anomaly-detection-app/anomaly-detection-dql-best-practice)).

The Help page has a step-by-step example, and the rule editor tests your pattern on a real description.

### What it changes in your tenant

- **One pipeline and one route per profile**, named `Severity Assistant: <profile> ...` so they are
  recognisable. Processors the app does not own, in those pipelines or others, are never edited.
- **Fields written on events it touches:** `event.severity`, plus `sa.source` (what decided it),
  `sa.original_severity` (what it arrived with) and
  `sa.unmatched` (if you choose to flag unmatched events). Its working fields are discarded before storage.
- **Stored in the app, not in the tenant's data:** the label mapping, profiles and rules, in App State.
  No Grail lookup tables are created.
- **Removal:** each profile's pipeline and route can be removed from the app, and *Reset the app*
  deletes what it stored and, optionally, the pipelines and routes it deployed. Severities already written to events stay: they cannot be un-written.

## How to install

> **Use a non-production tenant first.** The app writes OpenPipeline settings and, once a route is
> enabled, changes `event.severity` on events. Severities already written to Grail cannot be un-written.

**You need** a Dynatrace SaaS tenant with Grail and OpenPipeline for events, permission to install
apps (`app-engine:apps:install`), and for the people using the app, permission to run apps
(`app-engine:apps:run`, part of the standard user policy) plus access matching the scopes the app
requests. The app asks for exactly these eight, and uses nothing else:

| Scope | Used for |
|---|---|
| `storage:events:read`, `storage:buckets:read` | Event history, discovery and the Validate screen (queries on `dt.davis.events`) |
| `settings:objects:read` | Reading the app's pipeline and route, and the list of your anomaly detectors (`builtin:davis.anomaly-detectors`) |
| `settings:objects:write` | Creating, updating and removing the app's pipeline and its route entry |
| `state:app-states:read`, `:write`, `:delete` | Storing the label mapping, profiles and rules |
| `davis:analyzers:execute` | Suggesting threshold patterns from real event descriptions |

The app itself does not use the OpenPipeline configuration API, the schema API or any Grail lookup table,
so `openpipeline:configurations:*`, `settings:schemas:read`, `davis:analyzers:read` and `storage:files:*`
are not needed to run it. People will usually also want to **review the generated pipeline and route in
Settings** (the header has links to both), and those pages need read access, so the policy below adds
read-only grants for that.

Publishing edits routing for the whole tenant, so limit who can write the two OpenPipeline settings
schemas. Reading the anomaly-detector schema is separate and read-only. The policy for someone who
publishes, with the Settings review grants marked:

```
// The app: write and read its own pipeline and route
ALLOW settings:objects:read, settings:objects:write
  WHERE settings:schemaId IN ("builtin:openpipeline.davis.events.pipelines",
                              "builtin:openpipeline.davis.events.routing");

// The app: list your anomaly detectors (read only)
ALLOW settings:objects:read
  WHERE settings:schemaId = "builtin:davis.anomaly-detectors";

// The app: its own state, events and the pattern analyzer
ALLOW state:app-states:read, state:app-states:write, state:app-states:delete;
ALLOW storage:events:read, storage:buckets:read;
ALLOW davis:analyzers:execute;

// Reviewing the pipeline and route in Settings (read only; the app does not use these)
ALLOW settings:schemas:read;
ALLOW openpipeline:configurations:read;
```

**A tenant that never saved a route.** Settings shows a built-in "Default route" even when no routing settings
object exists behind it, so reading the routing schema returns an empty list. The app treats that as "no routes
yet" and creates the routing object the first time you enable a route (your policy needs `settings:objects:write`
on the routing schema, as above). A missing read grant on the routing schema also returns an empty list, in which
case enabling the route is refused with an error.

People who only look (no publishing) can use the same policy with `settings:objects:write` removed from the
first statement and `state:app-states:write` and `:delete` removed. Leave out the detector statement and
the app still works, but its detector picker is empty and rules on a detector show an id instead of a name.
Whether a given Settings page needs the last two lines can differ between tenants and releases, so test
review with a non-admin user. Read access is enough to review; edit the pipeline in this app, not in
Settings, so the next publish does not overwrite it.

**Cost.** Using the app consumes query capacity: it queries events when you open it. The rule
screens and label fill rates look at the last two hours; the Validate screen looks at 24 hours by default
(a few GB scanned on a busy tenant) and offers other windows. Shouldn't amount to much

The app id is `my.severity.assistant`.

### Option A: from source

Needs Node.js 24 and the Dynatrace App Toolkit (installed by `npm install`).

```bash
git clone https://github.com/fjghumphries/severity-assistant.git
cd severity-assistant
npm install
```

`app.config.json` holds a placeholder tenant URL, so pass your own (for example
`https://<environment-id>.apps.dynatrace.com/`):

```bash
npm run deploy -- --environment-url https://<environment-id>.apps.dynatrace.com/
# builds and installs the app; opens a browser login on first use
```

> `npm run deploy` installs the **development build**, which includes a Debug panel on the Settings
> screen used for the repository's own test cycle. It is harmless for evaluation but writes test data,
> so do not click its buttons on a tenant you care about. The release zip below does not contain it.

### Option B: the release zip

Download `severity-assistant-<version>.zip` from the
[Releases page](https://github.com/fjghumphries/severity-assistant/releases) (take the newest) and check it against
the `.sha256` file next to it. It is built from a tagged commit with the debug tooling removed.

An app bundle is installed through the App Engine **Registry API** (`POST …/registry/v1/apps`, bearer
token with the `app-engine:apps:install` scope). See the
[API reference](https://docs.dynatrace.com/docs/dynatrace-api/platform-api/platform-app-engine-registry-v1/apps-post)
for the exact request. A custom app's id must start with `my.`; this one does.

> **Status:** installing this zip through the Registry API has not yet been verified end to end by the
> maintainers. If it does not work for you, use Option A and please open an issue.

## Try it safely

Use a non-production tenant and a narrow test profile.

1. **Map one or two labels you already use** (team, environment, application) in the **Setup** wizard.
2. **Create a profile with a narrow matcher** that selects only your test event, for example
   `matchesValue(event.name, "MYTEST-*")`. The first profile Setup creates for you starts with an opt-in matcher
   (events carrying `sa.optin = true`) until you choose one, so it touches nothing until you decide. Do not choose "All events"
   for a test: the app's route goes first and would take every event in the tenant.
3. **Add a rule for the event and an exception on a label**, review the diff, publish, and enable the
   route. Check the outcome on the **Validate** screen (its **Explain an event** table shows what each recent event would get), or with this query:

   ```
   fetch dt.davis.events, from:-24h
   | filter isNotNull(sa.source)
   | summarize events = count(),
       by:{event.name, sa.source, sa.original_severity, event.severity, sa.proposed_severity}
   | sort events desc
   ```

When you are done, uninstall the test profile's pipeline on the **Pipeline** screen and remove the profile on the **Profiles** screen (or use **Settings > Remove and reset** to start over). Questions and feedback are
welcome as issues on this repository.

## Known limitations

- **Pipeline groups and bucket assignment** are out of scope, and a profile cannot be a member of a
  pipeline group (the stages the app writes are silently ignored there).
- **Dynatrace Spaces** is not supported.
- **Routing is first-match-wins.** Each profile's route goes first. A profile that takes every
  event (matcher `true`) makes routes below it, including other teams' pipelines, stop receiving them.
  Give a profile a narrow matcher; the app asks you to confirm before you choose "All events".
- **Limits:** about 990 exceptions per profile (one processor each, against a platform limit of 1,000),
  rules effectively unlimited (they share one lookup table), up to 4 conditions per rule. The app
  refuses to publish something that would not fit rather than writing a partial pipeline. The full list
  is on the **Help** page.
- **Severity by value depends on stable event descriptions.** If a detector changes the wording or number
  format in `event.description`, update and retest the pattern before publishing.
- **Test against a saved, routed pipeline**, not OpenPipeline Preview.

## Contributing

Build, test and release instructions are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Changelog

See [CHANGELOG.md](CHANGELOG.md) and the [Releases page](https://github.com/fjghumphries/severity-assistant/releases).
