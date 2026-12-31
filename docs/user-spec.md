# Pipeline

Pipeline is an app that allows a sales team to track prospective customers as they progress through a sales cycle. The primary goal is to **increase sales velocity**, moving from first contact to revenue through well-defined stages as fast as possible.

The users are the sales team that interacts with prospective customers. They log those interactions to maintain a detailed history of the engagement. An interaction can change the stage of the sales opportunity. The timing of these stage changes allows the app to measure velocity, or the amount of time it takes to move between stages.

The active sales stages are:

* 1: Qualify
* 2: Refine
* 3: Evaluate
* 4: Negotiate
* 5: Implement
* 6: Go live

And then there are some inactive stages:

* 90: Stalled
* 91: Disqualified
* 99: Lost

Active stages are strictly ordered. However, an opportunity can move forward or backward, even skipping stages. An opportunity can move to an inactive stage at any time, and an inactive opportunity can be revived by moving it back to an active stage. Moving to an inactive stage does not count as progress, despite its higher number.

See [Tracking sales velocity](#tracking-sales-velocity) for how the duration between stages is calculated.

## Entities

Pipeline manages four core entities:

* Customer: The org we’re selling to
* Workload: A work stream that has its own sales cycle
* Event: An update to a customer or workload, representing new information or a change of state
* Participant: Someone on our side who works with customers

A customer has one or more workloads. Each new customer automatically gets one workload, which can be left unnamed, for example to track progress before the details are known. Events are logged against a customer and, optionally, one of that customer’s workloads. They are append-only, describing an interaction or a state change for the customer’s or workload’s attributes. Customer and workload attributes are derived as the accumulation of all of the state changes for each attribute at a given snapshot in time. This allows you to see a full history of changes, track velocity (e.g. moving between stages), and audit modifications.

Customers and workloads have core properties to identify them:

* ID: System-generated, immutable, unique ID, such as a UUID
* Name: User-provided name. It can contain spaces and special characters.
* Label: URL-friendly and human-readable. Defaults to a “slug” of the name, which the user can change.

Customer names and labels are required and must be globally unique. Workload names and labels are optional and must be unique only within their customer. For example, two customers can each have a workload named “Warehouse Modernization”.

Names and labels are attributes like any other, so they are changed with events. Because end-user URLs are defined by labels, changing a label can break links. The app should redirect a former label to the current one, unless that label has since been reused elsewhere.

### Workload

Each workload has its own lifecycle and is related to other workloads only by the owning customer. Workloads track their own attributes:

* Stage: See above
* Size: A dollar amount for the overall size of the opportunity
* Close date: The date that the deal will be finalized, though not necessarily implemented
* Competitors: Zero to many items from a pre-defined list of competitors
* Source environments: Zero to many items from a pre-defined list of sources, e.g. “MySQL, self-managed”
* Owners: Zero to many participants
* Collaborators: Zero to many participants

A workload without a name is one whose details aren’t known yet. It isn’t a special type of workload: it can have events, a stage, and any other attribute, and it can be named later. A customer can have many unnamed workloads. Because there is no name to recognize them by, lists should show an unnamed workload’s start date, owners, and latest comment. Its URL uses its ID until it has a label.

### Customer

Customers are the organizations to whom we’re selling. Customers have attributes useful for slicing and dicing pipeline data:

* Segment: Select, Enterprise, Corporate, SMB, Public Sector
* Region: NORTHAM, LATAM, EMEA, JAPAC
* Industry: Fixed enumeration of industries (values TBD)
* Cohorts: Zero to many groupings, such as by use case or campaign
* Lifetime value: A rough dollar amount that a customer is likely to spend over the duration of the relationship. This is user-entered and likely includes other spending and company size.
* Owners: Zero to many participants
* Collaborators: Zero to many participants

### Event

An event captures information about a customer or workload, such as notes from a meeting. An event is also the only way to update an attribute on a workload or customer. Events are append-only. Unlike workloads and customers, events don’t have name or label properties, only system-generated identifiers.

There are two types of events, depending on what they describe:

* A customer event references only a customer and can update only that customer’s attributes.
* A workload event references a customer and one of its workloads, and can update only that workload’s attributes.

Events also differ by who initiates them:

* A user event is initiated by a user and requires a comment.
* A system event is generated by the app, for example to set the default owner of a new workload.

An event tracks two timestamps, both normalized to UTC, as well as the time zone of the user that created the event:

* Valid time: When the change took effect, as specified by the user
* System time: When the app recorded the event

### Participant

A participant is anyone on our side who is involved with a customer or workload, whether or not they use the app. If they do use the app, the participant is linked to their sign-in. People who work for the customer are not participants.

Participants have the following properties:

* ID: System-generated, immutable, unique ID
* Email: Required and unique
* Label: Unique, URL-friendly, and human-readable. Defaults to everything before the @ in the email address.
* Name: Human-readable name

Each participant has a page that lists the customers and workloads they own or collaborate on. Unlike customers and workloads, changes to a participant’s own properties are not tracked with events.

Customers and workloads each have owners and collaborators. The user who creates a customer or workload is its owner by default. This is recorded as a system event, created in the same transaction as the customer or workload.

### Attributes

These rules apply to every customer and workload attribute:

* There are no default values. An attribute that hasn’t been set by an event is empty (null).
* Removing an attribute’s value resets it to empty. This is done with an event, so the earlier value remains in the history.
* Attributes with zero to many items are sets: the order of the items doesn’t matter. An event adds or removes individual items, leaving the others as they are.
* Users see a flat model, where each attribute has a single current value (or set of items). The details of how that value was derived stay hidden.

### Reference data

Pre-defined values, such as stages, segments, regions, industries, cohorts, competitors, and source environments, are reference data. They are managed separately from customers and workloads, and their own changes are not tracked over time. A value that is no longer needed is retired rather than deleted: it can’t be newly selected, but remains wherever it is already used.

## User journeys

The primary interaction is a sales team member logging an *interaction* by adding an event. Less frequently, users create new customers and workloads, look for what to work on next, or review the team’s velocity.

Any signed-in user can add events to any customer or workload.

### Adding an event

Adding an event is a primary activity, which users might do multiple times a day. It’s vital to remove as much friction as possible from the process to encourage users to provide their data. If it’s a hassle, they’re less likely to use the app.

To ensure consistency and quality, users must always pick customers and workloads from a list. This should support type-ahead, with keyboard navigation, to enable quick data entry. Users should be able to add an event from any page. If they start from a customer or workload, it should be pre-filled.

In general, a new event will be attached to an existing workload. In this case, the user will search for their workload by name, label, or even a recent comment in a related event. Having selected the workload, they’ll go straight to the create event form, with the workload and customer pre-filled.

Less frequently, but no less importantly, a user will need to create a new workload for an existing customer. This should be a wizard-like workflow, where they select a customer, create a workload, and then go straight to the new event. The user is asked for the workload’s name, but can skip it if it isn’t known yet.

Finally, there’s the even less likely scenario where the user will need to create a new customer and then a new event. The customer’s name is required. The user can optionally name the workload that is automatically created with the customer.

An event can also be about a customer as a whole, rather than a specific workload. In this case, the user selects or creates the customer and goes straight to the event form.

Two users often work separately on what turns out to be the same workload. To help avoid duplicates, the app should show similar existing names when a user creates a customer or workload, without preventing them from continuing.

All attributes other than a customer’s name and label are optional when creating a customer or workload.

The event form consists of:

* Comment: A required description of the interaction
* Attributes: Optional updates to any of the attributes, showing their existing values. The most important is the stage. One event can update several attributes.
* Valid time: When the interaction happened, defaulting to now
* Collaborator: A checkbox to add the user as a collaborator, off by default. Adding an event doesn’t otherwise make someone a collaborator.

The form can also let the user update the customer and the workload at the same time. This creates a customer event and a workload event with the same system time.

Everything created in this process must be transactional. For example, if the user has created a new workload in order to create a new event and that event fails for whatever reason, the newly created workload must also be rolled back. Likewise, if the user cancels, nothing is saved. If saving fails, the user shouldn’t lose what they’ve entered.

### Updating attributes

The only way to update a workload’s or customer’s attributes is with an event. For example, a user can update the size of the Warehouse Modernization workload for the customer Acme Corp. From the UI, they’d select the workload and then the size attribute. They’d see the existing value, enter a new one, and add a comment to describe the update.

Most updates won’t be logged at the exact time they happened. For example, a salesperson might log their changes several days after a meeting. They should be able to specify the *valid time* for their update, while the app maintains the *system time* when that change was recorded. A valid time can’t be in the future.

Precise times aren’t important, but the order of events within a day is. For an earlier day, the user only needs to pick the date. The new event is placed after any others already logged for that customer or workload on that day, and the user can move it earlier.

For a given snapshot in time, which defaults to now, an attribute’s value comes from the event that:

1. Sets that attribute,
2. Was recorded at or before the snapshot (system time), and
3. Has the most recent valid time at or before the snapshot. If there’s a tie, the most recently recorded event applies.

(This is bread-and-butter bitemporal tracking.)

For example, a user logs on Monday that a workload moved to Negotiate that day. On Wednesday, another user logs that it moved to Evaluate the previous Friday. The current stage is still Negotiate, and the history now shows that Evaluate came before it.

There is no separate concept of a correction. Events only state what was effective when. To change what was effective on a given date, a user adds another event with that valid time.

### Prioritizing opportunities

Helping users decide what to work on next is the core benefit of the app. When a user comes to the landing page, the app should provide a prioritized list of workloads to engage.

The list is ordered by a score that combines:

* Stage duration: How long the workload has been in its current stage
* Close date: How soon the deal is due to be finalized. Overdue dates score the highest.
* Size: The dollar amount of the opportunity
* Participation: Whether the current user is an owner or collaborator

The measures start out with equal weight, and a missing value adds nothing to the score. Each workload should show the main reason for its position, e.g. “Closes in 7 days”. The list is a table with one row per workload, to fit as many as possible on the screen.

The list includes everyone’s workloads. The current user affects the order, but doesn’t filter the list. Inactive workloads are hidden by default, and so are those that are live, because there’s nothing left to work on. A close date counts only until the deal is signed, i.e. before the Implement stage. Workloads that don’t have a stage yet are included.

This is a starting point. The approach to prioritization will change, for example to consider qualitative aspects, like “blocked” or “escalate” in event comments, so it should be easy to replace.

A user should be able to click through a workload or customer to see the details, traversing links across all of the entities.

### Tracking sales velocity

There should be a separate report that tracks sales velocity, i.e. the duration between stages, allowing users to slice and dice by attributes.

The duration between two stages is the last occurrence of the higher stage minus the first occurrence of the lower stage:

* An occurrence is when the workload’s accumulated stage changes to that stage, based on valid time. An event that repeats the current stage is not a new occurrence.
* Moving backward and forward again adds to the duration. This is intentional, because it represents the actual cost. For example, a workload that enters Qualify on January 1, Refine on January 10, Qualify again on January 15, and Refine again on January 20 took 19 days to get from Qualify to Refine.
* Time spent in an inactive stage is included.
* A negative duration counts as zero.
* If a workload never entered one of the two stages, there is no duration. It’s left blank and excluded from averages, not counted as zero.
* A workload without a stage is excluded from velocity tracking. Its clock starts when a stage is first set.

Because the durations of neighboring stages can overlap, the full cycle, from Qualify to Go live, is measured directly and not by adding up the individual durations.

For each pair of neighboring stages and for the full cycle, the report should show the median, the average, and the number of workloads, as well as the trend by quarter. Workloads still in progress should be shown separately, with the time they’ve spent in their current stage. Slicing by an attribute uses its value as of the snapshot, which defaults to now.

This is the first of many reports. Others will also be derived from the accumulated events.

### Browsing customers and workloads

Every page should link to a list of all customers and a list of all workloads. Each has one row per customer or workload, which links to its details. The lists are split into pages, and can be filtered by the same attributes as search results.

### Search

Every page should have a global search bar. It should provide type-ahead for the most common entry points, customers and workloads. Search must tolerate typos and support fuzzy matching.

Type-ahead suggests only customers and workloads. They can match on:

* Their current names and labels, which rank the highest. Former names aren’t included.
* The comments of their events, which rank lower. More recent comments rank higher than older ones.

Whether customers or workloads rank higher depends on what the user is looking for. For example, workloads should rank higher when adding an event, but only customers should appear when choosing the customer for a new workload. In the global search bar, the best match comes first.

A full results page should show each matching customer or workload once, along with its best matching comment. A matching customer should also list its workloads, including unnamed ones. Inactive workloads are included and marked as such.

Results should show facets for entities as well as entity properties: stage, size, close date, competitor, source environment, owner, segment, region, industry, and cohort. Workloads can also be filtered by their customer’s properties. The results page should work without a search term, to browse and filter all customers and workloads.

## Future considerations

These are not part of the first version, but the design shouldn’t rule them out:

* More intelligent prioritization
* Multi-tenancy, where each organization, identified by the domain of its users’ email addresses, has its own separate data
* Merging duplicate workloads, which is expected to be common
* Moving events from one workload to another
* Fine-grained entitlements, including which reference data can be edited by users and which only by admins
* A user interface for managing reference data
* Additional reports
* Customer contacts, file attachments, notifications, and exporting data
