import type { SearchFilters } from '../api/pipeline_api.ts';
import type { Issue } from '../api/result.ts';
import { add_filter_params, get_text, parse_filters } from './filter_form.ts';

export interface SearchParams {
	text: string;
	filters: SearchFilters;
	page: number;
}

/** Reads a search from its address. Anything that isn't valid is left out and reported. */
export function parse_search(
	params: URLSearchParams,
	locale: string,
): { search: SearchParams; issues: Issue[] } {
	const issues: Issue[] = [];
	const page = Number(get_text(params, 'page'));
	return {
		search: {
			text: get_text(params, 'q'),
			filters: parse_filters(params, locale, issues),
			page: Number.isInteger(page) && page > 0 ? page : 1,
		},
		issues,
	};
}

/** The one address for a search, without anything that's empty or a default */
export function get_search_params({
	text,
	filters,
	page,
}: SearchParams): URLSearchParams {
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	add_filter_params(params, filters);
	if (page > 1) params.set('page', String(page));
	return params;
}
