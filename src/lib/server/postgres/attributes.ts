import type { EventChanges } from '../api/pipeline_api.ts';

export type Entity = 'customer' | 'workload';

interface Attributes {
	/** Stored in a column of the event */
	single: (keyof EventChanges)[];
	/** Stored in a separate table for each set, named after the event and the item */
	sets: { attribute: keyof EventChanges; table: string; column: string }[];
	/** Values that must be in a reference data table, which has the same name as its key */
	reference: Partial<Record<keyof EventChanges, string>>;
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
			cohorts: 'cohort',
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
			competitors: 'competitor',
			source_environments: 'source_environment',
		},
	},
};
