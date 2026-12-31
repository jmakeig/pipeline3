# Pipeline  
Pipeline is an app that allows a Sales team to track prospective customers as they progress through a sales cycle. The primary goal is to **increase sales velocity**, moving from first contact to revenue through well defined stages as fast as possible.   
  
The users are the sales team that interacts with prospective customers. They log those interactions to maintain a detailed history of the engagement. An interaction can change the stage of the sales opportunity. The timing of these stage changes allows the app to measure velocity, or the amount of time it takes to move between stages.   
  
The sales stages are:  
  
* 1: Qualify  
* 2: Refine  
* 3: Evaluate  
* 4: Negotiate  
* 5: Implement  
* 6: Go live  
  
And then there are some terminal states  
  
* 90: Stalled  
* 91: Disqualified  
* 99: Lost  
  
Stages are strictly ordered. However an opportunity can move forward or backward, even skipping stages. Duration between stages should be calculated as the difference between the last occurrence of the higher stage and the first occurrence of the lower stage. 

## Entities

A pipeline manages three core entities: 

* Customer: The org we’re selling to
* Workload: Different work streams that each have their own sales cycle
* Event: An update to a workload reprsenting new information or a change of state

A Customer has zero to many workloads. Each customer has a default, unnamed workload, for example to track progress before the details are known. Events are logged against a workload. They are append only, describing an interaction or a state change for one of the customer’s or workload’s attributes. Cusotmer and workload attributes are derived as the accumlation of all of the state changes for each attribute at a given snapshot in time. This allows you to see a full history of changes, track velocity (e.g. moving between stages), and audit modifications.

Each entity has core properties to identify it and provide bookkeeping aobut its history.

* ID: System-generated immutable unique ID, such as a UUID
* Name: User-provided name that’s unique to the entity. It can contain spaces and special characters.
* Label: Unique, URL-friendly, human-readable. Defaults to a “slug” of the name and has the same uniqueness.

Since names and labels are user-defined, they are mutable. Because end-user URLs are defined by labels this can break links. The app should maintain a look-up table to suggest redirects for URLs that haven’t been otherwise redefined elsewhere. 


### Workload
  
A prospective customer can have zero or more workloads. Each workload has its own lifecycle and is related only by the owning customer. Workloads track their own attributes:

* Stage: See above
* Size: A dollar amount for the overall size of the opportunity
* Close date: The date that the deal will be finalized, though not necessarily implemented
* Competitors: Zero or many items from a pre-defined list of competitors
* Source Environment: Zero to many items from a pre-defined list of sources, e.g. “MySQL, self-managed”

### Customer

Customers are the organizations to whom we’re selling. Customers have attributes useful for slicing and dicing pipeline data:

* Segment: Select, Enterprise, Corporate, SMB, Public Sector
* Region: NORTHAM, LATAM, EMEA, JAPAC
* Industry: Fixed enumeration of industries (values TBD)
* Cohort: User-defined groupings, such as by use case or campaign
* Lifetime Value: A rough dollar amount on what a customer is likely to spend over its duration. This is user-entered and likely includes other spending and company size.

### Event

An event captures information about a workload, such as notes from a meeting. An event is also the only way for a user to update an attribute on a workload or customer. As such, events are append-only. Unlike workload or customer entities, events don’t have name or label properites, only system-generated identifiers. An event tracks the timestamp of the update, normalized to UTC, but also tracking the timezone of the user that created the event.
  
## User Journeys   
The primary interaction is a Sales team member logging an *interaction*. It’s vital that this is as low-friction as possible because users might be doing this multiple times a day. When logging an interaction the user selects the customer or one of the customer’s workloads and then provides a required text description of the interaction. Optionally they can also any of the workload’s attributes. The most important update is the stage. The workload’s attributes are derived from the last interaction that sets the value. The app logs the interaction and records the timestamp, creating an append-only timeline for the customer-workload.   
  
To ensure consistency/quality, users must always pick from lists of customers or customer-workloads. This should support type-ahead (with keyboard navigation) to enable quick data entry.   
  
Less frequently, users also need to create new customers or add a new workload to an existing customer. Users should be able to do that in the event creation flow.   
  
* Is the interaction related to a workload? If that workload exists, pick it from a list.   
* If the workload doesn’t exist, create it inline, defaulting all of the optional attributes.   
    * Does the customer for the workload exist? If so, select that from a list and associate the new workload to that.   
    * If not, create a new customer inline, defaulting all of the optional attributes.   
    * If the user cancels, rollback any inline created workload or customer.  
* If the interaction is about a customer, and not a specific workload, select an existing customer from a list.   
* If the customer doesn’t exist, create it inline, as above.   

### Updating workload attributes

The only way to update a workload or customer’s attributes is with an event. A user event, i.e. initiated by a user, requires a comment to describe the update. For example, a user can update the stage attribute of the Warehouse Modernization workload for the customer, Acme Corp. From the UI, they’d select the workload and then the size attribute. They‘d enter a new value for the size, seeing the existing value. Most updates won’t happen at the exact time when they happened. For example, a salesperson might log her changes several days after a meeting. She should be able to specify the *valid time* for her update, which the app maintains the *system time* when that change was recorded. Thus for any point in time, the attribute’s value is the first valid update prior whose system time is greater. (This is bread and butter bitemporal tracking.)

### Prioritizing opportunities

When a user comes to the landing page, the app should provide a prioritized list of customer-workloads to engage. This should consider stages that haven’t progressed as well as opportunitity size along with qualitative aspects, like “blocked” or “escalate” in relevant event comments. A user should be able to click through a workload or customer to see the details, traversing links across all three entities. 

### Tracking sales velocity

There shoudl be a separate report that tracks sales velocity, i.e. the duration between stages, allowing users to slice and dice by attributes. 

### Search

Every page should have a global search bar. It should provide type-ahead for the most common entry point, customer and workload names and labels. Lower ranking should match on text in event comments. Results should show facets for entities as well as entity properties.

### Adding an event

Adding an event is a primary activity. It‘s vital to reduce as much friction to the process to encourage users to provide their data. If it‘s a hassle, they’re less likely to use the app. In general, a new even will be attached to an existing workload. In this case, the user will search for their workload by name, label, or even a recent comment in a related event. Having selected the workload, they’ll go straight to the create event form, pre-seeding the workload and customer. 

Less frequently, but not less importantly, a user will need to create a new workload for an existing customer. This should be a wizard-like workflow, where they select a cusotmer, create a workload with the minimum required info (name, label), and then go straight to the new event.

Finally, there’s the even less likely scenario where the user will need to create a new customer, a new, perhaps temporary workload, and then then a new event.

In all three cases, all new entities created must be transactional. For example, the user has created a new workload in order to create a new event and that event fails for whatever, reason, the newly created workload must also be rolled back. 