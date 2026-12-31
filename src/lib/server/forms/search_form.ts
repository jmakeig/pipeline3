import { parse_amount } from '../../format.ts';
import { facet_names } from '../api/facets.ts';
import type { SearchFilters } from '../api/pipeline_api.ts';
import type { Issue } from '../api/result.ts';
import { is_date } from '../api/validation.ts';

export interface SearchParams {
	text: string;
	filters: SearchFilters;
	page: number;
}

/**
 * Reads a search from its address, which can come from the filter form, where amounts are written in
 * the locale of the user. Anything that isn't valid is left out and reported.
 */
export function parse_search(
	params: URLSearchParams,
	locale: string,
): { search: SearchParams; issues: Issue[] } {
	const issues: Issue[] = [];
	const get = (name: string) => params.get(name)?.trim() ?? '';

	const get_amount = (name: string): number | undefined => {
		const text = get(name);
		if (!text) return undefined;
		const amount = parse_amount(text, locale);
		if (amount === undefined) {
			issues.push({ field: name, message: 'Enter an amount' });
			return undefined;
		}
		// Whole amounts look the same in every locale, so the address can be shared.
		return Math.round(amount);
	};
	const get_date = (name: string): string | undefined => {
		const text = get(name);
		if (!text) return undefined;
		if (is_date(text)) return text;
		issues.push({ field: name, message: 'Enter a valid date' });
		return undefined;
	};

	const values: SearchFilters['values'] = {};
	for (const facet of facet_names) {
		const chosen = [...new Set(params.getAll(facet).filter(Boolean))];
		if (chosen.length > 0) values[facet] = chosen.sort();
	}
	const page = Number(get('page'));
	return {
		search: {
			text: get('q'),
			filters: {
				values,
				size_min: get_amount('size_min'),
				size_max: get_amount('size_max'),
				close_from: get_date('close_from'),
				close_to: get_date('close_to'),
			},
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
	const { values, ...ranges } = filters;
	const params = new URLSearchParams();
	if (text) params.set('q', text);
	for (const facet of facet_names) {
		for (const value of values[facet] ?? []) params.append(facet, value);
	}
	for (const [name, value] of Object.entries(ranges)) {
		if (value !== undefined) params.set(name, String(value));
	}
	if (page > 1) params.set('page', String(page));
	return params;
}
