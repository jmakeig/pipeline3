import type {
	FacetName,
	Facets,
	SearchFilters,
	SearchResult,
} from './pipeline_api.ts';

// Filters and the numbers next to them, for any implementation to use

export const facet_names: FacetName[] = [
	'type',
	'stage',
	'owner',
	'segment',
	'region',
	'industry',
	'cohort',
	'competitor',
	'source_environment',
];

/** Stands for "not set", e.g. to find workloads without a stage */
export const unset = '-';

/** What a customer or workload can be filtered by */
export interface FilterableEntity {
	type: SearchResult['type'];
	/**
	 * Its values, or none if they aren't set. A name that's left out doesn't apply, so filtering by it
	 * leaves out this entity, e.g. a customer when looking for a stage.
	 */
	values: Partial<Record<Exclude<FacetName, 'type'>, string[]>>;
	size?: number | null;
	/** A day, like "2026-12-31" */
	close_date?: string | null;
}

function get_values(
	entity: FilterableEntity,
	facet: FacetName,
): string[] | undefined {
	if (facet === 'type') return [entity.type];
	const values = entity.values[facet];
	return values?.length === 0 ? [unset] : values;
}

function is_between<Value extends number | string>(
	value: Value | null | undefined,
	min: Value | undefined,
	max: Value | undefined,
): boolean {
	if (min === undefined && max === undefined) return true;
	if (value === null || value === undefined) return false;
	return (
		(min === undefined || value >= min) && (max === undefined || value <= max)
	);
}

/** An entity has to match every filter, but only one of the values chosen for each. */
function is_match(
	entity: FilterableEntity,
	filters: SearchFilters,
	ignored?: FacetName,
): boolean {
	return (
		is_between(entity.size, filters.size_min, filters.size_max) &&
		is_between(entity.close_date, filters.close_from, filters.close_to) &&
		facet_names.every((facet) => {
			const chosen = filters.values[facet];
			return (
				facet === ignored ||
				!chosen?.length ||
				get_values(entity, facet)?.some((value) => chosen.includes(value))
			);
		})
	);
}

export function filter<Entity extends FilterableEntity>(
	entities: Entity[],
	filters: SearchFilters,
): { matches: Entity[]; facets: Facets } {
	const facets = {} as Facets;
	for (const facet of facet_names) {
		const counts = new Map(
			(filters.values[facet] ?? []).map((value) => [value, 0]),
		);
		for (const entity of entities) {
			// Ignoring what's chosen here shows how many each of the other values would add.
			if (!is_match(entity, filters, facet)) continue;
			for (const value of new Set(get_values(entity, facet))) {
				counts.set(value, (counts.get(value) ?? 0) + 1);
			}
		}
		facets[facet] = [...counts].map(([value, count]) => ({ value, count }));
	}
	return {
		matches: entities.filter((entity) => is_match(entity, filters)),
		facets,
	};
}
