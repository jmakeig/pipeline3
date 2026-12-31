import type { Customer, TimelineEvent, Workload } from './pipeline_api.ts';

/** The value of every attribute of a customer and a workload */
export type AttributeValues = Omit<
	Customer & Workload,
	'id' | 'customer_id' | 'created_at' | 'name' | 'label'
> & { name: string | null; label: string | null };

/**
 * The values that were in effect after these events, which start with the latest, as in a timeline.
 * Attributes that the events don't mention are empty.
 */
export function accumulate(events: TimelineEvent[]): AttributeValues {
	const values: AttributeValues = {
		name: null,
		label: null,
		segment: null,
		region: null,
		industry: null,
		lifetime_value: null,
		cohorts: [],
		stage: null,
		size: null,
		close_date: null,
		competitors: [],
		source_environments: [],
		owners: [],
		collaborators: [],
	};
	for (const { changes } of events.toReversed()) {
		for (const [attribute, change] of Object.entries(changes)) {
			const key = attribute as keyof AttributeValues;
			if (change !== null && typeof change === 'object') {
				const members = new Set(values[key] as string[]);
				for (const member of change.remove ?? []) members.delete(member);
				for (const member of change.add ?? []) members.add(member);
				Object.assign(values, { [key]: [...members] });
			} else if (change !== undefined) {
				Object.assign(values, { [key]: change });
			}
		}
	}
	return values;
}
