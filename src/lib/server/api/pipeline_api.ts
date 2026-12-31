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
