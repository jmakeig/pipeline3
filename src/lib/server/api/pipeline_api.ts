import type { Result } from './result.ts';

/**
 * All of the business logic, independent of the database.
 *
 * Each call is a complete action: it either succeeds or changes nothing. Results and errors use
 * only the types in this folder, never those of a specific database.
 *
 * Invalid input is returned as a Result with everything that's wrong. Only exceptional problems, such
 * as an unavailable database, are thrown.
 */
export interface PipelineApi {
	get_status(): Promise<Status>;

	/** Adds someone on our side. Unlike customers and workloads, participants have no history. */
	create_participant(
		input: NewParticipant,
	): Promise<Result<Participant, NewParticipant>>;

	/** Everyone on our side, in order of name */
	list_participants(): Promise<Participant[]>;

	/**
	 * Logs an interaction, along with the customer and workload it's about if they're new.
	 */
	create_event(input: NewEvent): Promise<Result<CreatedEvent, NewEvent>>;

	/**
	 * These return values as they were recorded at the snapshot, which defaults to now. The result is
	 * undefined if the customer or workload doesn't exist, or didn't yet.
	 */
	get_customer(id: string, snapshot?: Date): Promise<Customer | undefined>;
	get_workload(id: string, snapshot?: Date): Promise<Workload | undefined>;

	/**
	 * Finds a customer by its label or ID, as used in URLs. A former label also works, unless
	 * another customer uses it now.
	 */
	find_customer(label_or_id: string): Promise<Customer | undefined>;

	/** The same for a workload of a customer */
	find_workload(
		customer_id: string,
		label_or_id: string,
	): Promise<Workload | undefined>;

	/** Finds a participant by their label or ID, as used in URLs. */
	find_participant(label_or_id: string): Promise<Participant | undefined>;

	/** What a participant owns or collaborates on now, in order of name */
	get_participation(participant_id: string): Promise<Participation>;

	/**
	 * The events of a customer or workload, starting with the latest valid time. Those of a customer
	 * don't include the events of its workloads.
	 */
	list_events(entity: {
		type: 'customer' | 'workload';
		id: string;
	}): Promise<TimelineEvent[]>;

	/** Undefined if there's no such customer or workload event */
	get_event(id: string): Promise<SavedEvent | undefined>;

	/** The workloads of a customer, starting with the one that has the most recent event */
	list_workloads(customer_id: string): Promise<WorkloadSummary[]>;

	/** Everyone's workloads, starting with the one to work on next */
	list_priorities(query: PriorityQuery): Promise<PrioritizedWorkload[]>;

	/** Customers and workloads that match what someone is typing, starting with the best match */
	suggest(query: SuggestionQuery): Promise<Suggestion[]>;

	/**
	 * Finds customers and workloads by name, label, or comment, starting with the best match, or
	 * all of them if there's no text. Inactive workloads are included.
	 */
	search(query: SearchQuery): Promise<SearchResults>;

	/**
	 * How long workloads take between stages. Uses values as they were recorded at the snapshot, and
	 * leaves out workloads that don't match the filters.
	 */
	get_velocity(query: VelocityQuery): Promise<VelocityReport>;

	/** Everything that can be chosen from a list, including retired values */
	list_choices(): Promise<Choices>;

	/** The stages a workload has been through, in the order in which they happened */
	get_stage_history(
		workload_id: string,
		snapshot?: Date,
	): Promise<StageOccurrence[] | undefined>;

	/**
	 * How long a workload took between neighboring active stages and for the full cycle. Leaves out
	 * any pair where the workload never entered one of the two.
	 */
	get_stage_durations(
		workload_id: string,
		snapshot?: Date,
	): Promise<StageDuration[] | undefined>;
}

export interface Status {
	/** The number of the latest schema change that was applied, or null if there are none */
	schema_version: number | null;
}

export interface NewParticipant {
	email: string;
	name: string;
	/** Defaults to everything before the @ in the email */
	label?: string;
}

export interface Participant {
	id: string;
	email: string;
	label: string;
	name: string;
}

export interface NewEvent {
	/** The ID of the signed-in participant. This comes from the session, never from a form. */
	author: string;
	customer: { id: string } | { new: NewCustomer };
	/**
	 * Null if the event is only about the customer. A new customer always gets one workload: the one
	 * described here or, if this is null, one without a name.
	 */
	workload: { id: string } | { new: NewWorkload } | null;
	comment: string;
	/** Defaults to now */
	valid_time?: ValidTime;
	/** The author's time zone, e.g. "America/Los_Angeles". It decides when a day starts and ends. */
	time_zone: string;
	/** If the event is about a workload, this also creates a customer event, at the same time. */
	customer_changes?: CustomerChanges;
	workload_changes?: WorkloadChanges;
	/** Adds the author as a collaborator on the workload or, if there's none, the customer */
	add_author_as_collaborator?: boolean;
}

export interface NewCustomer {
	name: string;
	/** Defaults to a slug of the name */
	label?: string;
}

export interface NewWorkload {
	/** Null if the details aren't known yet */
	name: string | null;
	/** Defaults to a slug of the name */
	label?: string;
}

export type ValidTime =
	/** An exact time */
	| { at: Date }
	/**
	 * A day, like "2026-12-31". Goes after everything already logged that day for the same workload or
	 * customer or, if specified, right before one of those events.
	 */
	| { date: string; before_event?: string }
	/** The same time as another event of the workload or customer, to change what was effective then */
	| { same_as_event: string };

/** In all changes, leaving out an attribute doesn't change it and null clears it. */
export interface CustomerChanges {
	name?: string;
	label?: string;
	segment?: string | null;
	region?: string | null;
	industry?: string | null;
	lifetime_value?: number | null;
	cohorts?: SetChange;
	owners?: SetChange;
	collaborators?: SetChange;
}

export interface WorkloadChanges {
	/** Clearing the name also clears the label. */
	name?: string | null;
	label?: string;
	stage?: number | null;
	size?: number | null;
	/** A day, like "2026-12-31" */
	close_date?: string | null;
	competitors?: SetChange;
	source_environments?: SetChange;
	owners?: SetChange;
	collaborators?: SetChange;
}

/** Everything that an event of either type can change */
export type EventChanges = Omit<
	CustomerChanges & WorkloadChanges,
	'name' | 'label'
> & {
	name?: string | null;
	label?: string | null;
};

/** Attributes that can have several values. An event adds and removes some of them. */
export type SetAttribute =
	| 'cohorts'
	| 'competitors'
	| 'source_environments'
	| 'owners'
	| 'collaborators';

/** Attributes with at most one value, which an event replaces */
export type SingleAttribute = Exclude<keyof EventChanges, SetAttribute>;

/** Members that aren't mentioned stay as they are. */
export interface SetChange {
	add?: string[];
	remove?: string[];
}

/** The input as it was saved, along with what was added to it */
export interface CreatedEvent extends Omit<NewEvent, 'valid_time'> {
	customer_id: string;
	/** For a new customer, this is its first workload, even if the event is only about the customer. */
	workload_id: string | null;
	customer_event_id: string | null;
	workload_event_id: string | null;
	valid_time: Date;
	system_time: Date;
}

export interface Customer {
	id: string;
	name: string;
	label: string;
	segment: string | null;
	region: string | null;
	industry: string | null;
	lifetime_value: number | null;
	cohorts: string[];
	owners: string[];
	collaborators: string[];
	created_at: Date;
}

export interface Workload {
	id: string;
	customer_id: string;
	name: string | null;
	label: string | null;
	stage: number | null;
	size: number | null;
	close_date: string | null;
	competitors: string[];
	source_environments: string[];
	owners: string[];
	collaborators: string[];
	created_at: Date;
}

export interface StageOccurrence {
	stage: number;
	entered_at: Date;
	/** Null for the current stage */
	left_at: Date | null;
}

export interface StageDuration {
	from_stage: number;
	to_stage: number;
	milliseconds: number;
	completed_at: Date;
}

export interface CustomerSummary {
	id: string;
	name: string;
	label: string;
}

/** Enough to recognize a workload, even if it doesn't have a name */
export interface WorkloadSummary {
	id: string;
	customer: CustomerSummary;
	name: string | null;
	label: string | null;
	stage: number | null;
	/** The names of its owners */
	owners: string[];
	/** The valid time of its first event */
	started_at: Date;
	latest_comment: string | null;
}

export interface SavedEvent {
	id: string;
	customer: CustomerSummary;
	/** Null if the event is only about the customer */
	workload: WorkloadSummary | null;
	author: Participant;
	/** Null for a system event */
	comment: string | null;
	valid_time: Date;
	system_time: Date;
	time_zone: string;
}

export interface TimelineEvent {
	id: string;
	author: Participant;
	/** Whether the app created this event, rather than a user */
	is_system: boolean;
	/** Null for a system event */
	comment: string | null;
	valid_time: Date;
	system_time: Date;
	time_zone: string;
	changes: EventChanges;
}

export type Role = 'owner' | 'collaborator';

/** Someone who is both an owner and a collaborator is listed as an owner. */
export interface Participation {
	customers: { customer: CustomerSummary; role: Role }[];
	workloads: { workload: WorkloadSummary; role: Role }[];
}

export interface PriorityQuery {
	/** The ID of the participant to put their own workloads higher for. This doesn't leave any out. */
	participant: string;
	/** Decides which day it is */
	time_zone: string;
	/** Whether to include workloads that are inactive or live. They come last. */
	include_finished?: boolean;
}

export interface PrioritizedWorkload {
	workload: WorkloadSummary;
	stage_since: Date | null;
	size: number | null;
	close_date: string | null;
	/** That of the participant the list is for */
	role: Role | null;
	/** Whether it's inactive or live, so there's nothing left to do */
	is_finished: boolean;
	/** Only for comparing workloads in the same list */
	score: number;
	/** What contributes the most to its position. Null if nothing is known about it yet. */
	reason: PriorityReason | null;
}

export type PriorityReason =
	/** Days until it closes, which are negative if it's overdue */
	| { type: 'close_date'; days: number }
	| { type: 'stage_duration'; days: number; stage: number }
	| { type: 'size'; amount: number };

export interface SuggestionQuery {
	text: string;
	/** Which to include. The first one ranks higher. */
	types: Suggestion['type'][];
	/** Ranks the best match first, whatever its type. The order of the types only settles ties. */
	is_best_first?: boolean;
	/**
	 * Finds only names that could be mistaken for the text, to avoid creating a duplicate. For
	 * workloads, this looks only at those of the given customer.
	 */
	similar_names?: { customer_id: string | null };
}

export type Suggestion = {
	/** The comment that matched, or null if a name or label did */
	matched_comment: string | null;
} & (
	| { type: 'customer'; customer: CustomerSummary }
	| { type: 'workload'; workload: WorkloadSummary }
);

export type FacetName =
	| 'type'
	| 'stage'
	| 'owner'
	| 'segment'
	| 'region'
	| 'industry'
	| 'cohort'
	| 'competitor'
	| 'source_environment';

export interface SearchFilters {
	/**
	 * IDs, or "-" for those where it's not set. Within a facet, any of them can match. Workloads also
	 * have the segment, region, industry, and cohorts of their customer.
	 */
	values: Partial<Record<FacetName, string[]>>;
	size_min?: number;
	size_max?: number;
	/** Days, like "2026-12-31" */
	close_from?: string;
	close_to?: string;
}

export interface SearchQuery {
	text: string;
	filters: SearchFilters;
	/** Starts with 1 */
	page: number;
	page_size: number;
}

export type SearchResult = {
	/** The comment that matches best, if any do */
	matched_comment: string | null;
} & (
	| { type: 'customer'; customer: Customer; workloads: WorkloadSummary[] }
	| {
			type: 'workload';
			workload: WorkloadSummary;
			size: number | null;
			close_date: string | null;
	  }
);

/** How many results each value has, given all of the other filters */
export type Facets = Record<FacetName, { value: string; count: number }[]>;

export interface SearchResults {
	/** Only those on the requested page */
	results: SearchResult[];
	/** How many there are on all pages */
	total: number;
	facets: Facets;
}

/** Neighboring active stages or, for the full cycle, the first and last ones */
export interface VelocityStep {
	from_stage: number;
	to_stage: number;
}

export type ComparedFacet = Exclude<FacetName, 'type'>;

export interface VelocityQuery {
	filters: SearchFilters;
	/** What the trend and comparison are about. Defaults to the full cycle. */
	step?: VelocityStep;
	compare_by: ComparedFacet;
	/** The last day to include, like "2026-12-31". Defaults to now. */
	as_of?: string;
	/** Decides when a day or quarter starts and ends */
	time_zone: string;
}

export interface DurationSummary {
	/** How many workloads have a duration */
	count: number;
	/** In milliseconds. Null if there are no workloads. */
	median: number | null;
	average: number | null;
}

export interface VelocityReport {
	/** Every pair of neighboring stages, followed by the full cycle */
	steps: (VelocityStep & DurationSummary)[];
	/** The one that the trend and comparison are about */
	step: VelocityStep;
	/**
	 * By the quarter in which the workload last reached the later stage. Has at most the last eight
	 * quarters, including those without any workloads.
	 */
	trend: ({ year: number; quarter: number } & DurationSummary)[];
	/** A workload with several values counts for each of them. "-" stands for "not set". */
	comparison: ({ value: string } & DurationSummary)[];
	/** Workloads in an active stage other than the last one, by how long they've been in it */
	in_progress: ({
		stage: number;
		/** Starts with the longest */
		workloads: { workload: WorkloadSummary; milliseconds: number }[];
	} & DurationSummary)[];
	/** How many workloads match the filters, whether or not they have any durations */
	total: number;
	facets: Facets;
}

export interface Choice {
	id: string;
	name: string;
	/** Retired values can't be newly chosen. */
	is_retired: boolean;
}

export interface StageChoice extends Omit<Choice, 'id'> {
	id: number;
	is_active: boolean;
}

export interface Choices {
	stages: StageChoice[];
	segments: Choice[];
	regions: Choice[];
	industries: Choice[];
	cohorts: Choice[];
	competitors: Choice[];
	source_environments: Choice[];
}
