import { redirect } from '@sveltejs/kit';
import type { FacetName, SearchResult } from './api/pipeline_api.ts';
import {
	get_search_params,
	parse_search,
	type SearchParams,
} from './forms/search_form.ts';
import { api } from './index.ts';

const page_size = 25;

/** What only workloads can be filtered by */
const workload_facets: FacetName[] = [
	'stage',
	'competitor',
	'source_environment',
];

/**
 * Loads a page of customers and workloads that can be filtered. If there's a type, it has only those,
 * and its address leaves out the type and filters that don't apply.
 */
export async function load_search_page(
	path: string,
	url: URL,
	locale: string,
	type?: SearchResult['type'],
) {
	const { search, issues } = parse_search(url.searchParams, locale);
	const { filters } = search;
	if (type) {
		search.text = '';
		delete filters.values.type;
	}
	if (type === 'customer') {
		for (const facet of workload_facets) delete filters.values[facet];
		search.filters = { values: filters.values };
	}

	const get_url = (changes: Partial<SearchParams> = {}) => {
		const params = get_search_params({ ...search, ...changes });
		return params.size > 0 ? `${path}?${params}` : path;
	};
	// The filter form submits every field, even empty ones. This keeps the address short.
	if (
		issues.length === 0 &&
		get_search_params(search).toString() !== url.searchParams.toString()
	) {
		redirect(307, get_url());
	}

	const [{ results, total, facets }, choices, participants] = await Promise.all(
		[
			api.search({
				...search,
				filters: type
					? {
							...search.filters,
							values: { ...search.filters.values, type: [type] },
						}
					: search.filters,
				page_size,
			}),
			api.list_choices(),
			api.list_participants(),
		],
	);
	const { page } = search;
	const last_page = Math.max(1, Math.ceil(total / page_size));
	if (page > last_page) redirect(307, get_url({ page: last_page }));

	const { type: type_facet, ...other_facets } = facets;
	return {
		path,
		search,
		issues,
		/** As entered, to show again if there's a problem */
		entered: Object.fromEntries(url.searchParams),
		results,
		total,
		facets: type ? other_facets : { type: type_facet, ...other_facets },
		choices,
		participants,
		first: (page - 1) * page_size + 1,
		previous_url: page > 1 ? get_url({ page: page - 1 }) : null,
		next_url: page < last_page ? get_url({ page: page + 1 }) : null,
	};
}
