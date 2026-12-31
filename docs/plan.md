# Pipeline: Plan

_Last updated: 2026-12-31_

Sources: [user-spec.md](user-spec.md) and [technical-spec.md](technical-spec.md). This file tracks questions and decisions. The user spec was updated to match these decisions on 2026-12-31, including the items marked "Assumed".

## Status

| Phase | State |
|-------|-------|
| 1. User spec Q&A | **Done** (2026-12-31) |
| 2. Technical spec Q&A | **Spec updated** (2026-12-31): awaiting Justin's review |
| 3. Implementation plan | **Drafted** (2026-12-31): awaiting Justin's review |
| 4. Build | **Milestones 1 to 8 built** (2026-12-31): awaiting Justin's review of milestone 8 |

**Next steps:**

1. Justin reviews milestone 8: the velocity report.
2. Google sign-in, then staging.

## Implementation plan

Each milestone ends with something Justin can try or check. Work stops for review after each one.

1. **Foundation.** Codespace starts PostgreSQL 18. SvelteKit project with the approved dependencies at exact versions, plus scripts for formatting, checking and testing. Script that applies the numbered `.sql` files.
   - _Done when:_ a fresh Codespace runs an empty app that connects to the database.
2. **Data model and API.** The API interface and its PostgreSQL implementation (D66), without any pages. Tables for customers, workloads, events, participants, reference data and sessions. Views for accumulated values and stage history. Reference data and sample data.
   - _Done when:_ tests that call the API pass for creating events (including rollback when one fails), late entries, ties, cleared values, sets, and every velocity rule in the user spec, including the 19-day example.
   - _Needs from Justin:_ the industry, competitor and source environment values, or approval of a drafted list.
3. **Sign-in and page layout.** Development sign-in page, session hook, and the shared mobile-first layout and styles.
   - _Done when:_ you can choose a participant, see who you are on every page, and sign out.
4. **Adding an event.** Type-ahead for customers and workloads, the three paths, customer-only events, similar-name suggestions, and the event form, all calling the API from milestone 2. The core of the app.
   - _Done when:_ all paths work on a phone-sized screen, and a failed save keeps what the user typed.
5. **Customer, workload and participant pages.** Current values, event timeline, links between them, and redirects from former labels.
   - _Done when:_ you can add an event from a page and see the values and timeline change.
6. **Landing page.** Prioritized list using the first scoring approach, kept separate so it is easy to replace.
   - _Done when:_ the sample data ranks sensibly, and each row shows its main reason.
7. **Search.** Global search bar on every page, using the type-ahead from milestone 4, and the results page with facets.
   - _Done when:_ misspelled names and words from comments find the right workload.
8. **Velocity report.** Durations by stage, slicing by attributes, workloads in progress, and the quarterly trend.
   - _Done when:_ the report matches figures worked out by hand from the sample data.

After these: Google sign-in, then staging, then production.

## Decisions

| # | Date | Decision |
|---|------|----------|
| D1 | 2026-12-30 | A "temporary" workload is **just a workload without a name and label**, not a special type or state. Name and label are optional on workloads and can be set later. A customer can have many unnamed workloads. |
| D2 | 2026-12-30 | Every customer gets **one unnamed workload by default**, created with the customer. A customer therefore starts with one workload, not zero as the spec says. |
| D3 | 2026-12-30 | **Consolidating duplicate workloads is a common activity**, because users often work separately on what turns out to be the same workload. It is a matter of user incentives or automation, **not entity modeling**. Design deferred to a later round. |
| D4 | 2026-12-30 | Every event references a customer and, optionally, one of that customer's workloads. |
| D5 | 2026-12-30 | **Customer events** and **workload events** can be modeled as separate types. A customer event can update only customer attributes; a workload event can update only workload attributes. |
| D6 | 2026-12-30 | The UI may let a user submit a customer event and a workload event together. They are applied in one transaction with the same system time. |
| D7 | 2026-12-30 | **Attribute value at a snapshot:** among events that set the attribute and whose system time is at or before the snapshot, take the one with the latest valid time at or before the snapshot. Tie-break: the latest system time wins (assumed; see Q3a). |
| D8 | 2026-12-30 | An event's valid time cannot be in the future, i.e. later than its system time. |
| D9 | 2026-12-30 | **Attributes have no default values.** An attribute that no event has set is NULL. "Defaulting" optional attributes during inline creation means leaving them NULL. |
| D10 | 2026-12-30 | A new workload has no stage. **A workload with no stage is excluded from velocity tracking**; its clock starts at the valid time of the first event that sets a stage. |
| D11 | 2026-12-30 | **Duration between two stages** is the last occurrence of the higher stage minus the first occurrence of the lower stage, by valid time. An occurrence is a point where the **accumulated** stage changes to that stage, not every event that sets it. A negative duration counts as zero: `MAX(duration, 0)`. Rework is included on purpose, because it reflects the actual cost. Durations of adjacent stages can overlap, so the full cycle is measured end to end, not by adding them up. |
| D12 | 2026-12-30 | Stalled, Disqualified and Lost are **inactive** stages, not "terminal" (the spec's term). Any of them can be revived by an event that sets an active stage. |
| D13 | 2026-12-30 | Time spent inactive counts towards durations under D11. Inactive stages are not "higher" than active ones, so moving to one is not progress. (Assumed from the discussion of Q5) |
| D14 | 2026-12-30 | **Participant** is a new entity, alongside customer, workload and event. |
| D15 | 2026-12-30 | Customers and workloads each have **owners** and **collaborators**, each zero to many participants. |
| D16 | 2026-12-30 | The owner defaults to the user who creates the customer or workload. |
| D17 | 2026-12-30 | Events are either **user events** (initiated by a user, comment required) or **system events** (generated by the app). |
| D18 | 2026-12-30 | The default owner (D16) is set by a system event, created **in the same transaction** as the customer or workload. This keeps D9 intact: the value comes from an event, not a default. |
| D19 | 2026-12-30 | A participant is **anyone on our side**, whether or not they use the app, and is linked to a sign-in if they have one. People at the customer are not participants. |
| D20 | 2026-12-30 | Any signed-in user can log events on any customer or workload. Knowingly too broad; fine-grained entitlements are deferred. |
| D21 | 2026-12-30 | The landing page shows everyone's workloads by default. Being an owner or collaborator **raises a workload's priority** for the current user but does not filter the list. |
| D22 | 2026-12-30 | Logging an event does not make the user a collaborator. The event form has an opt-in checkbox to add them. |
| D23 | 2026-12-30 | The landing page ranks workloads by **quantitative measures only**: stage duration, close date and size, plus the boost in D21. Qualitative signals ("blocked", "escalate") are out for now, but the design must not rule them out later. |
| D24 | 2026-12-30 | **Intelligent prioritization is the core benefit of the app.** It needs dedicated design work and possibly several approaches (see To-do). The first ranking is a starting point, so it must be easy to replace. |
| D25 | 2026-12-30 | The first ranking is a **score**: each measure in D23 adds points, and the total sets the order. |
| D26 | 2026-12-30 | Valid time defaults to now and can be set earlier. **The relative order of events within a day matters; precision of minutes or below does not.** |
| D27 | 2026-12-30 | One event can change several attributes, with one comment and one valid time. The same goes for a combined submission (D6). |
| D28 | 2026-12-30 | **Velocity is always calculated on valid times, as of a system time that defaults to now.** |
| D29 | 2026-12-30 | **No voiding or "correction" concept.** Events only assert what was effective when, and accumulation (D7) does the rest. To change what was effective on a date, log another event with that valid time. |
| D30 | 2026-12-30 | Moving an event to another workload (reparenting) is deferred, along with consolidating workloads (D3). |
| D31 | 2026-12-30 | **Customer names and labels are globally unique. Workload names and labels are unique within their customer.** Unnamed workloads (D1) are exempt, so a customer can have several. |
| D32 | 2026-12-30 | **Names and labels are bitemporal attributes, set through events like any other.** Uniqueness (D31) applies to current values. Old labels redirect using that history, unless something else now uses the label. |
| D33 | 2026-12-30 | Multi-value attributes (owners, collaborators, competitors, source environments) are **unordered sets**. |
| D34 | 2026-12-30 | **Users see a flat model.** Everywhere in the app, including report filters, an attribute has one value: the accumulated value at the snapshot time, which defaults to now. Bitemporal details stay hidden. |
| D35 | 2026-12-30 | History, for velocity or audit, is a separate concern from the flat model (D34). |
| D36 | 2026-12-30 | "Deleting" an attribute's value resets it to NULL, through an event like any other change. Earlier values stay in the history. |
| D37 | 2026-12-30 | **Reference data** (e.g. industry, cohort, segment, region, competitor, source environment, stage) is managed separately from customers and workloads and is **not bitemporal**. |
| D38 | 2026-12-30 | Start fresh, with no import of existing data. |
| D39 | 2026-12-30 | Out of the first version: customer contacts, attachments, notifications and export. (Comment search was also on this list until D41.) |
| D40 | 2026-12-30 | Expect many reports over time, all queried from the accumulated events. Velocity is the only one required for the first version. |
| D41 | 2026-12-31 | **Global search on every page** (added to the user spec by Justin): type-ahead on customer and workload names and labels, lower-ranked matches on event comments, and facets for entities and their properties. |
| D42 | 2026-12-31 | **Search must tolerate typos and support fuzzy matching.** |
| D43 | 2026-12-31 | Search includes inactive workloads. It matches current names and labels only, not former ones. (Old links still redirect, D32.) |
| D44 | 2026-12-31 | **Adding an event has three paths** (added to the user spec by Justin), from most to least common: an existing workload; a new workload for an existing customer; a new customer and workload. Each leads straight to the event form with the customer and workload filled in. |
| D45 | 2026-12-31 | When picking a workload for an event, users can find it by name, label or **a recent comment**. |
| D46 | 2026-12-31 | Everything created while adding an event is saved in **one transaction** with the event. If the event fails, nothing is saved. |
| D47 | 2026-12-31 | **Customers always need a name and label.** A workload's name can be skipped, which means it is temporary or unknown (D1). |
| D48 | 2026-12-31 | A new customer automatically gets one workload (D2), which the user can optionally name while creating the customer. The flow does not create a second one. |
| D49 | 2026-12-31 | **Type-ahead suggests only customers and workloads.** They match on their names and labels, and on the comments of their events, with more recent comments ranked higher. |
| D50 | 2026-12-31 | Whether customers or workloads rank higher in type-ahead **depends on the context**, i.e. which one the user is looking for. |
| D51 | 2026-12-31 | A participant has an **email, label and name**. The label defaults to everything before the @ in the email. Each has a page listing their customers and workloads, and changes to their own details are not tracked with events. Assumed: email and label are unique, so a clash (same prefix, different domain) needs a different label. |
| D52 | 2026-12-31 | **Event storage:** a typed column per attribute, plus a list of the attributes the event sets, so "cleared" differs from "not mentioned". Set members (e.g. competitors) go in separate tables, recorded as added or removed. |
| D53 | 2026-12-31 | **Casing exceptions** to `lower_snake_case` are agreed and recorded in the technical spec. |
| D54 | 2026-12-31 | **Approved starting dependencies:** `svelte`, `@sveltejs/kit`, `@sveltejs/vite-plugin-svelte`, `@sveltejs/adapter-node`, `vite`, `typescript`, `svelte-check`, `prettier`, `prettier-plugin-svelte`, `pg`, `@types/pg`, `@types/node`. No ORM. Anything else needs Justin's approval first. |
| D55 | 2026-12-31 | **Current values come from views, except names and labels**, which are also stored on `customer` and `workload` so the database can enforce uniqueness (D31). They are updated in the same transaction as the event. The stored value is the accumulated current one (D7), so a rename logged late with an older valid time does not overwrite a newer name. |
| D56 | 2026-12-31 | **Events are append-only by convention:** the app has no way to update or delete one. The database does not enforce this. |
| D57 | 2026-12-31 | **The database enforces the other rules that must always hold:** no future valid times, a workload belongs to its event's customer, user events have a comment, and reference values exist. TypeScript handles the workflow, transactions and friendly errors. |
| D58 | 2026-12-31 | Reference data lives in database tables, with a "retired" flag instead of deletion, so foreign keys stay valid. |
| D59 | 2026-12-31 | **No triggers. Events are created only through the app**, which runs a proper transaction. When an event sets a name or label, the app updates the stored value (D55) in that transaction, reading it from the view. |
| D60 | 2026-12-31 | **Search uses `pg_trgm`** for names, labels and comments, with no separate search service. |
| D61 | 2026-12-31 | **Google sign-in is stubbed for now.** Sessions are real from the start: a session table, a secure cookie, and one server hook that sets the current participant, which is all the rest of the app reads. In development, a page lets the user pick a participant. It exists only when the build-time `dev` flag is on. |
| D62 | 2026-12-31 | **Two PostgreSQL schemas:** `pipeline` for entity, event and reference data tables, and a separate one for sessions (assumed name: `auth`). Each has its own DDL and seed files. |
| D63 | 2026-12-31 | **Schema changes are ordered `.sql` files applied in sequence.** The database records which version is loaded, and a small script applies only the newer files. No migration tool yet. |
| D64 | 2026-12-31 | **Tests use Node's built-in test runner against a real PostgreSQL database**, focused on accumulation, velocity and transactions. Browser tests come later. |
| D65 | 2026-12-31 | **Development uses the official `postgres:18` Docker image**, started automatically with the Codespace. |
| D66 | 2026-12-31 | **Three layers in the middle tier:** form handling and input validation; an API interface covering all business logic; and an implementation of it with SQL specific to PostgreSQL. Each API call is a complete action, and nothing specific to the database leaves the implementation. |
| D67 | 2026-12-31 | **Every task works without JavaScript**, using ordinary forms and page loads. JavaScript only makes it faster. |
| D68 | 2026-12-31 | **URLs are `entity/label`, falling back to `entity/id`.** Workloads are nested under their customer, because their labels are unique only there. Events have no label, so they use their ID. Details are in the technical spec. |
| D69 | 2026-12-31 | The drafted reference data (industries, source environments, competitors) is good enough to start with. It is in `db/reference_data.sql`. |
| D70 | 2026-12-31 | **Validation problems are returned, not thrown**, in a `Result` with all of the issues and the original input. Only exceptional problems are thrown. |
| D71 | 2026-12-31 | **`null` means something exists but has no value; `undefined` means it isn't there.** In an event's changes, `null` clears an attribute and leaving it out means it wasn't mentioned. |
| D72 | 2026-12-31 | `playwright` is approved, with Chromium and WebKit, to check pages in a real browser. |
| D73 | 2026-12-31 | **Dates, numbers, and currency follow the user's locale**, which comes from the browser's `Accept-Language` header, so it needs no cookie or JavaScript. Amounts are always US dollars, and are also read in that locale. Text stays in English. |
| D74 | 2026-12-31 | **An event's place in the timeline is chosen when adding it**, because saved events can't change (D26). It can go before another event of the same day, or have the same valid time as one, to change what was true then. In both cases the form starts with the values from that time. _Assumed unless Justin objects._ |
| D75 | 2026-12-31 | A customer's history shows only the events about the customer as a whole. Each workload has its own. _Assumed unless Justin objects._ |
| D76 | 2026-12-31 | **Databases use UTF-8, UTC, and PostgreSQL's own collation**, and names shown to people are sorted with `collate "unicode"`. Names are duplicates if they differ only in case or Unicode form. Sorting doesn't depend on the user's language, and search doesn't fully ignore accents. |
| D77 | 2026-12-31 | **How the first ranking scores each measure**, from 0 to 1 point: a close date from 90 days away (0) to overdue (1); a stage up to 90 days (1); size by its position among the listed workloads; 1 for being an owner or collaborator. That last one is never shown as the reason. All of it is in `src/lib/server/api/prioritize.ts`. _Assumed unless Justin objects._ |
| D78 | 2026-12-31 | **Live workloads are hidden from the landing page along with inactive ones**, because there's nothing left to work on. One link shows both. A close date stops counting from Implement on, because the deal is signed by then. _Assumed unless Justin objects._ |
| D79 | 2026-12-31 | **How search filters combine:** any of the values chosen within a filter, and all of the filters together. The number next to a value takes the other filters into account. A filter that only workloads have, such as stage, leaves out customers. "Not set" can be chosen too. _Assumed unless Justin objects._ |
| D80 | 2026-12-31 | **The velocity report** has the median, average, and number of workloads for each step. Choosing a step shows its trend and a comparison by one attribute. The trend covers at most the last eight quarters, by when the workload last reached the later stage, in the user's time zone. The filters are the same as for search. A workload with several values, such as two owners, counts for each. In progress means in an active stage before Go live. The snapshot is the end of a chosen day. _Assumed unless Justin objects._ |
| D81 | 2026-12-31 | **Lists of all customers and workloads** (`/customers`, `/workloads`) are linked from every page. They are tables, 25 rows a page, with the same filters as search, and include inactive workloads. Customers are in order of name, workloads in order of customer and then name. Phones and tablets show fewer columns. _Assumed unless Justin objects._ |
| D82 | 2026-12-31 | **The landing page is a table**, to show more at once. The main reason has its own column, "Why now". Phones and tablets show only that along with the customer and workload. |

## To-do

- [ ] **Smarter prioritization (D24).** Work out what makes a workload the best one to engage next, and compare approaches: tuned scoring, comparison with how past deals progressed, qualitative signals from comments, AI-generated suggestions. Decide how to tell whether the ranking improves velocity.
- [ ] **Speed of the landing page.** It works out the values of every workload each time, which takes about 0.2 seconds for 1,000 workloads. Searching takes as long, and the velocity report about 0.3 seconds. If the list gets longer than that, load fewer at a time or store the current values.
- [ ] **Merging workloads (D3).** Common, because users often work separately on the same workload. Work out what prompts users to clean up, what can be automated (e.g. spotting likely duplicates), and what happens to the duplicate's events, history and links.
- [ ] **Reparenting events (D30).** Let a user move an event to another workload. Closely related to merging, so design them together.
- [ ] **Fine-grained entitlements (D20).** Replace "any signed-in user can log events on anything". Includes:
  - [ ] Reference data (D37): decide for each list whether users can edit it or only admins can.
- [ ] **More reports (D40).** For example, the share of active workloads with a recent event, as an early sign that the app is being used.
- [ ] **Multi-tenancy.** Each organization, identified by the domain of its users' email addresses, has separate data. Work out: unique names and labels per tenant instead of globally (D31, D51), participants from another domain such as partners (D19), and public email domains.
- [ ] **Bulk loading.** Loading data without going through the app. Needs admin privileges and extra care to keep references and stored names (D59) consistent.
- [ ] **Declarative schema tool.** Keep the desired schema as DDL and have a tool work out the changes to get there. Candidates: pgschema, Atlas, pg-schema-diff. Check PostgreSQL 18 support, views, several schemas at once, and what is free. Always review the generated changes, because a rename can look like a drop and an add.
- [ ] **Spanner support (D66).** A second implementation of the API interface. Work out: replacements for `pg_trgm` search and the PostgreSQL views, its own schema files, and running the same API tests against it.
- [ ] **Google sign-in (D61). Must be done before deploying to staging.** Add routes that send the user to Google and handle their return, match participants by email, and store Google's account ID. Decide who can sign in (proposed: anyone in the organization's Google domain) and approve a library (proposed: `google-auth-library`).

## Open questions: user spec

### Round 1: events, time and stages

- [x] **Q1. Customer-level events.** Answered by D4-D6.
- [x] **Q2. Default workload.** Answered by D1 and D2.
- [x] **Q3. Which value is current.** Answered by D7 and D8. Follow-up:
  - [ ] **Q3a.** Tie-break in D7 is assumed unless Justin objects.
- [x] **Q4. Velocity with backward moves.** Answered by D11. Follow-up:
  - [ ] **Q4a.** Assumed unless Justin objects: durations to or from a stage never entered are blank, not zero. Note for the build: `GREATEST(NULL, 0)` returns 0 in PostgreSQL, so blanks need separate handling.
- [x] **Q5. Inactive stages.** Answered by D12 and D13.
- [x] **Q6. No stage yet.** Answered by D10.

### Round 2: people and daily use

- [x] **Q7. Ownership.** Answered by D14-D16. Follow-ups:
  - [x] **Q7a.** Who can be a participant. Answered by D19.
  - [x] **Q7b.** How D16 fits with D9. Answered by D17 and D18.
  - [x] **Q7c.** What owners and collaborators mean in practice. Answered by D20-D22.
- [ ] **Q8. Prioritization.** How the landing page ranks workloads:
  - [x] **Q8a.** Which signals count. Answered by D23.
  - [x] **Q8d.** How the measures combine at first. Answered by D25. Details assumed unless Justin objects: equal weights to start, missing values add nothing, overdue close dates score highest, and each row shows its main reason.
  - [x] **Q8b.** "Blocked"/"escalate" signals. Deferred by D23.
  - [ ] **Q8c.** Assumed unless Justin objects: inactive workloads are hidden by default, and workloads with no stage are shown.
- [x] **Q9. Logging an event.** What the form asks for:
  - [x] **Q9a.** Valid time precision. Answered by D26. Assumed unless Justin objects: for an earlier day the user picks only the date, and the event goes after that day's existing events for the same customer or workload; the user can move it earlier in the day.
  - [x] **Q9b.** Several attributes in one event. Answered by D27.
- [x] **Q10. Correcting mistakes.** Answered by D29. Follow-up:
  - [x] **Q10a.** What counts as an occurrence. Answered in D11.

### Round 3: names, lists and reports

- [x] **Q11. Names and labels.**
  - [x] **Q11a.** Uniqueness. Answered by D31.
  - [ ] **Q11b.** Assumed unless Justin objects: lists show unnamed workloads with start date, owner and latest comment; the URL uses the ID until there is a label.
  - [x] **Q11c.** Renames. Answered by D32.
- [ ] **Q12. Changing and clearing values.**
  - [ ] **Q12a.** Changing a set (D33). Assumed unless Justin objects: events add and remove members, and D7 applies to each member separately, so a late entry never drops members by accident.
  - [x] **Q12b.** Clearing a value. Answered by D36.
- [ ] **Q13. Velocity report.**
  - [x] **Q13a.** Which value applies when slicing. Answered by D34.
  - [ ] **Q13b.** Figures. Assumed unless Justin objects: median, average and number of workloads for each pair of neighboring stages and for Qualify to Go live, plus a simple trend by quarter.
  - [ ] **Q13c.** Workloads in progress. Assumed unless Justin objects: left out of completed durations; time in current stage shown separately.
- [x] **Q14. Reference data.** Answered by D37. Details:
  - [ ] **Q14a.** Assumed unless Justin objects: values are retired, not deleted, so past events still point to something. Still needed: the industry values.
  - [ ] **Q14b.** Assumed unless Justin objects: a customer can be in several cohorts, and the first version has no screen for editing reference data. Who can edit each list is deferred to entitlements (see To-do).
- [x] **Q15. Scope of the first version.** Answered by D38-D40.

### Round 4: search

- [ ] **Q16. Search (D41).**
  - [x] **Q16a.** Type-ahead. Answered by D49 and D50. Assumed unless Justin objects: name and label matches rank above comment matches (D41); when adding an event, workloads rank first; when choosing a customer for a new workload, only customers appear; in the global search bar, the best match comes first regardless of type; Enter opens a results page with facets.
  - [x] **Q16b.** What a result is. Answered by D49 for type-ahead: the customer or workload, not the comment. Assumed for the results page too, with the best matching comment shown underneath.
  - [ ] **Q16c.** Which facets? (Assumed unless Justin objects: entity type, stage, owner, segment, region, industry, cohort, competitor, source environment, plus ranges for size and close date; workloads take on their customer's properties)
  - [ ] **Q16d.** Can the results page be opened without a search term, as a filterable list of everything? (Assumed unless Justin objects: yes)
  - [ ] **Q16e.** Assumed unless Justin objects: fuzzy matching (D42) covers comments as well as names; inactive workloads are marked as such; a customer match also lists its workloads, including unnamed ones.

### Found while updating the spec

- [x] **Q18. Participant details.** Answered by D51.

### Round 5: adding an event

- [x] **Q17. Adding an event (D44-D50).**
  - [x] **Q17a.** Minimum details. Answered by D47. Assumed unless Justin objects: the label is generated from the name and can be edited.
  - [x] **Q17b.** Workloads for a new customer. Answered by D48.
  - [ ] **Q17c.** Assumed unless Justin objects: customer-only events (D4) are still possible in this flow, as a choice after picking a customer.
  - [ ] **Q17d.** Assumed unless Justin objects: creating a customer or workload shows similar existing ones first, without blocking, to prevent duplicates (D3).
  - [ ] **Q17e.** Assumed unless Justin objects: nothing is saved until the event is submitted, so cancelling needs no cleanup; if saving fails, the form keeps what was typed; "Add event" is available on every page and is pre-filled from a customer or workload page.

## Open questions: technical spec

- [x] **T1. Storing attribute changes.** Answered by D52.
- [x] **T2. Current values.** Answered by D55.
- [x] **T3. Exceptions to `lower_snake_case`.** Answered by D53.
- [x] **T4. Starting dependencies.** Answered by D54. Sign-in and testing libraries still to be discussed.
- [ ] **T5. Admin overrides.** Assumed unless Justin objects: an override is another event, so the history stays append-only.
- [x] **T6. Where the rules live.** Answered by D56 and D57.
- [x] **T7. Search.** Answered by D60.
- [x] **T8. Sign-in.** Answered by D61. Google sign-in is now a to-do.
- [x] **T9. Changing the schema over time.** Answered by D63.
- [x] **T13. URLs.** Answered by D68.
- [ ] **T10. File layout.** Assumed unless Justin objects: `db/changes/` has one numbered sequence for both PostgreSQL schemas, with `pipeline` and `auth` in separate files; `db/reference_data.sql` and `db/seed.sql` (sample data, development only) are separate; the script also saves the resulting schema to `db/current_schema.sql`.
- [x] **T11. Testing.** Answered by D64.
- [x] **T12. Development database.** Answered by D65.
- [ ] Database views that hide the bitemporal model (Justin's suggestion, D34): one for accumulated values at a snapshot, and probably another for stage history, which velocity needs
- [x] Foreign keys from bitemporal events to reference data. Answered by D58.
- [ ] How reference values are added before there is a screen for it
- [ ] Seed data: probably a static `.sql` file (Justin's suggestion, D38). It skips the app, so it must set stored names itself (D59)
- [ ] Making new reports easy to add on top of the accumulated events (D40)
