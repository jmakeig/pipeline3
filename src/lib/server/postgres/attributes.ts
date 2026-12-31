import type { SetAttribute, SingleAttribute } from '../api/pipeline_api.ts';

export type Entity = 'customer' | 'workload';

interface Attributes {
	/** Stored in a column of the event */
	single: SingleAttribute[];
	/**
	 * Stored in a separate table for each set, named after the event and the item. The column refers to
	 * the table with the same name, which has everything that can be in the set.
	 */
	sets: { attribute: SetAttribute; table: string; column: string }[];
	/** The reference data table that a single value must be in, which has the same name as its key */
	reference: Partial<Record<SingleAttribute, string>>;
}

/** How the attributes of customers and workloads are stored in their events */
export const attributes: Record<Entity, Attributes> = {
	customer: {
		single: [
			'name',
			'label',
			'segment',
			'region',
			'industry',
			'lifetime_value',
		],
		sets: [
			{
				attribute: 'cohorts',
				table: 'customer_event_cohort',
				column: 'cohort',
			},
			{
				attribute: 'owners',
				table: 'customer_event_owner',
				column: 'participant',
			},
			{
				attribute: 'collaborators',
				table: 'customer_event_collaborator',
				column: 'participant',
			},
		],
		reference: {
			segment: 'segment',
			region: 'region',
			industry: 'industry',
		},
	},
	workload: {
		single: ['name', 'label', 'stage', 'size', 'close_date'],
		sets: [
			{
				attribute: 'competitors',
				table: 'workload_event_competitor',
				column: 'competitor',
			},
			{
				attribute: 'source_environments',
				table: 'workload_event_source_environment',
				column: 'source_environment',
			},
			{
				attribute: 'owners',
				table: 'workload_event_owner',
				column: 'participant',
			},
			{
				attribute: 'collaborators',
				table: 'workload_event_collaborator',
				column: 'participant',
			},
		],
		reference: {
			stage: 'stage',
		},
	},
};
