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

- **Severity in business terms.** Set severity from business unit, application, tier and stage, and from
  values in `event.description`, with different severities at different values.
- **A generated pipeline.** Regenerated from the rules each time, so it always matches them. It is an
  ordinary OpenPipeline pipeline you can read (every processor has a plain-language description). Changes
  are shown as a diff before anything is written, and processors the app does not own are left alone.
- **Safe to undo.** The route stays off until you enable it, a narrow matcher limits it to the events you
  choose, and uninstalling removes only what the app created. Other teams' routes are never edited.
- **Standard severities.** 1 Critical, 2 Major, 3 Minor, 4 Warning, 5 Informational. Problems show only 1 to 3,
  and a problem's severity never decreases.
- **Verifiable.** Every event the app touches records what decided its severity (`sa.source`) and what it
  arrived with (`sa.original_severity`), and **Explain an event** on Validate shows what each recent event
  would get and why.

### An example

**Acme** has two business units, **Payments** and **Retail**, and its Dynatrace admin team wants a failed
payment to page on-call while a slow test environment does not. Every event arrives with the severity its
detector gave it, so today both look the same in ServiceNow.

The admin team keeps **one profile per business unit**. Each profile takes only that unit's events, so a
change for Payments cannot touch Retail:

| Profile | Takes events where | Rules |
|---|---|---|
| **Payments** | Business Unit is Payments | the rules below |
| **Retail** | Business Unit is Retail | none yet: its events keep the severity they arrive with |

In **Payments**, one rule and two exceptions cover the event "Failure rate increase". Exceptions are ordered
and the last one that matches wins, so the Stage exception goes last:

| | When | Severity |
|---|---|---|
| Rule | every Payments application | failure rate >= 5% Critical, >= 2% Major |
| Exception 1 | Application = Card Vault | failure rate >= 1% Critical, >= 0.5% Major (stricter) |
| Exception 2 | Stage = dev | Informational |

So 3% on the Payment Gateway in production is Major, 3% on Card Vault is Critical, and any failure rate in
a dev environment is Informational. A Dynatrace problem takes the severity of its most severe event, and a
workflow can read it to set the ServiceNow priority (Critical pages on-call, Major opens a P2, Minor a P3,
Warning and Informational open nothing). The workflow is not part of this app; the app makes the severity
worth acting on.

This separates **detection** from **severity policy**: detect the failure-rate condition once, then decide
how serious it is by business unit, application, environment and the measured value.

## Screenshots

**Rules for a profile, with an exception** (here Stage = dev sets Major):

[![Rules for a profile: rows per event or detector with their severity, and one exception on Stage = dev that sets Major](screenshot-rules-exception.png)](screenshot-rules-exception.png)

**Editing a rule**, with a severity read from a number in the event and a test against a real description:

[![The rule editor for a by-value rule: event name, severity from a number in the event, the pattern and its test, and thresholds for Critical and Major](screenshot-rule-editor.png)](screenshot-rule-editor.png)

**Validate**: what the app changed, and how severities flow from arrival to result:

[![The Validate screen: counts of processed and modified events, events over time, and a flow diagram from arrived severity through rule or exception to the final severity](screenshot-validate.png)](screenshot-validate.png)

## How it works

A first visit starts a short **Setup** (map your labels, create a first profile), which you can skip and run again
from Help. Then four steps:

1. **Profiles.** A profile is an independent pipeline and route with its own rules and its own matcher for the
   events it takes. Add one when a team wants its own severities while everyone else is left alone. One profile
   can be the **catch-all**, taking every event no other profile takes; its route is always placed last.
2. **Rules.** The **Quickstart** lists recent events and detectors so you can give each a severity in one pass.
   A **rule** sets the severity of an event name (exact, starts with, or contains) or of an anomaly detector,
   fixed or read from a number in `event.description`. Ordered **exceptions** on labels override it; the last
   matching exception wins.
3. **Pipeline.** Publish (the rules are compiled into a pipeline, shown as a diff against what is live, then
   written), enable the route (events start using it), and check the result.
4. **Validate.** Which severities events actually received, how they changed, and **Explain an event** for what
   your rules would give each recent event.

Rules and the label mapping live in the app's own state, not in a Grail lookup table. The pipeline is a
*compiled artifact*, regenerated from them. Each processor carries a plain-language description in
OpenPipeline, for example:

> Severity Assistant: exception #2 - set severity from a number in the event description (>=2 -> 1,
> below that, no severity from this rule) for events named "Failure rate increase" when Business Unit =
> Payments

### Severity by value and your own anomaly detectors

Events that Dynatrace Intelligence writes itself (such as a service's failure rate) update their description as
the problem develops, so a by-value rule follows them with no setup. For your own anomaly detectors:

- **Put the value in the description with the `{severity}` placeholder**, for example
  `Triggering Value: {severity}`. It holds the value that opened the alert and does not change if the alert
  escalates; for a severity that follows an escalation, use one detector per level.
- **Do not add fields to the detector's query** just to get the number into the text: a changing value counts as
  a new timeseries and opens a new problem each time (see the
  [DQL best practices for custom alerts](https://docs.dynatrace.com/docs/dynatrace-intelligence/anomaly-detection/anomaly-detection-app/anomaly-detection-dql-best-practice)).

The Help page has a step-by-step example, and the rule editor tests your pattern on a real description.

### What it changes in your tenant

- **One pipeline and one route per profile**, named `Severity Assistant: <profile> ...`. Processors the app does
  not own are never edited.
- **Fields written on events it touches:** `event.severity`, `sa.source` (what decided it) and
  `sa.original_severity` (what it arrived with), plus `sa.unmatched` if you flag unmatched events.
- **Stored in the app, not in the tenant's data:** labels, profiles and rules, in App State. No Grail lookup
  tables.
- **Removal:** each profile's pipeline and route can be removed from the app, and *Reset the app* deletes what it
  stored and, optionally, what it deployed. Severities already written to events stay.

## How to install

> **Use a non-production tenant first.** The app writes OpenPipeline settings and, once a route is
> enabled, changes `event.severity` on events. Severities already written to Grail cannot be un-written.

**You need** a Dynatrace SaaS tenant with Grail and OpenPipeline for events, permission to install apps
(`app-engine:apps:install`), and for users, `app-engine:apps:run` plus the scopes the app requests:

| Scope | Used for |
|---|---|
| `storage:events:read`, `storage:buckets:read` | Event history, discovery and Validate (queries on `dt.davis.events`) |
| `settings:objects:read` | Reading the app's pipeline and route, and your anomaly detectors (`builtin:davis.anomaly-detectors`) |
| `settings:objects:write` | Creating, updating and removing the app's pipeline and route |
| `state:app-states:read`, `:write`, `:delete` | Storing labels, profiles and rules |
| `davis:analyzers:execute` | Suggesting threshold patterns from real event descriptions |

Publishing edits routing for the whole tenant, so limit who can write the two OpenPipeline settings schemas. A
policy for someone who publishes (the last two lines are only for reviewing the pipeline in Settings):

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

// Reviewing the pipeline and route in Settings (read only)
ALLOW settings:schemas:read;
ALLOW openpipeline:configurations:read;
```

Without these grants the app says so ("No access") and switches publishing off; with read but not write access you
see the real state but cannot change it. For people who only look, drop `settings:objects:write` and
`state:app-states:write`/`:delete`. Without the detector line the app works, but its detector picker is empty.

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

1. **Map one or two labels you already use** in the **Setup** wizard.
2. **Create a profile with a narrow matcher** that selects only your test event, for example
   `matchesValue(event.name, "MYTEST-*")`. The first profile Setup creates starts on an opt-in matcher (events
   with `sa.optin = true`), so it touches nothing until you choose. Do not pick "All events" for a test: the
   route would take every event in the tenant.
3. **Add a rule and an exception**, review the diff, publish and enable the route. Check the outcome on
   **Validate**, or with:

   ```
   fetch dt.davis.events, from:-24h
   | filter isNotNull(sa.source)
   | summarize events = count(),
       by:{event.name, sa.source, sa.original_severity, event.severity}
   | sort events desc
   ```

When you are done, uninstall the profile's pipeline on **Pipeline** and remove the profile on **Profiles** (or use
**Settings > Remove and reset**). Questions and feedback are welcome as issues on this repository.

## Known limitations

- **Pipeline groups, bucket assignment and Dynatrace Spaces** are not supported.
- **Routing is first-match-wins.** A profile that takes every event (matcher `true`) makes routes below it,
  including other teams' pipelines, stop receiving them. Give a profile a narrow matcher; the app asks you to
  confirm before you choose "All events".
- **Limits:** about 990 exceptions per profile (one processor each, against a platform limit of 1,000), up to 4
  conditions per rule. The app refuses to publish something that would not fit. The full list is on the Help page.
- **Severity by value depends on stable event descriptions.** If a detector changes the wording or number format,
  update and retest the pattern before publishing.
- **Test against a saved, routed pipeline**, not OpenPipeline Preview.

## Contributing

Build, test and release instructions are in [CONTRIBUTING.md](CONTRIBUTING.md).

## Changelog

See [CHANGELOG.md](CHANGELOG.md) and the [Releases page](https://github.com/fjghumphries/severity-assistant/releases).
