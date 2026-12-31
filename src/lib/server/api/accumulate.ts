import type {
	Customer,
	SetChange,
	TimelineEvent,
	Workload,
} from './pipeline_api.ts';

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
	let values: AttributeValues = {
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
		values = {
			name: replace(values.name, changes.name),
			label: replace(values.label, changes.label),
			segment: replace(values.segment, changes.segment),
			region: replace(values.region, changes.region),
			industry: replace(values.industry, changes.industry),
			lifetime_value: replace(values.lifetime_value, changes.lifetime_value),
			cohorts: change_members(values.cohorts, changes.cohorts),
			stage: replace(values.stage, changes.stage),
			size: replace(values.size, changes.size),
			close_date: replace(values.close_date, changes.close_date),
			competitors: change_members(values.competitors, changes.competitors),
			source_environments: change_members(
				values.source_environments,
				changes.source_environments,
			),
			owners: change_members(values.owners, changes.owners),
			collaborators: change_members(
				values.collaborators,
				changes.collaborators,
			),
		};
	}
	return values;
}

/** Null clears a value, but undefined means that it wasn't mentioned. */
function replace<Value>(value: Value, change: Value | undefined): Value {
	return change === undefined ? value : change;
}

function change_members(
	members: string[],
	{ add = [], remove = [] }: SetChange = {},
): string[] {
	const changed = new Set(members);
	for (const member of remove) changed.delete(member);
	for (const member of add) changed.add(member);
	return [...changed];
}
