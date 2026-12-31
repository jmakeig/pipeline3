import { parse_amount } from '../../format.ts';
import { facet_names } from '../api/facets.ts';
import type { SearchFilters } from '../api/pipeline_api.ts';
import type { Issue } from '../api/result.ts';
import { is_date } from '../api/validation.ts';

// Filters in an address, which search and reports share

export function get_text(params: URLSearchParams, name: string): string {
	return params.get(name)?.trim() ?? '';
}

/** Undefined if there's no date, or if it isn't valid, which this adds to the issues */
export function get_date(
	params: URLSearchParams,
	name: string,
	issues: Issue[],
): string | undefined {
	const text = get_text(params, name);
	if (!text) return undefined;
	if (is_date(text)) return text;
	issues.push({ field: name, message: 'Enter a valid date' });
	return undefined;
}

/**
 * Reads filters, which can come from the filter form, where amounts are written in the locale of the
 * user. Anything that isn't valid is left out and added to the issues.
 */
export function parse_filters(
	params: URLSearchParams,
	locale: string,
	issues: Issue[],
): SearchFilters {
	const get_amount = (name: string): number | undefined => {
		const text = get_text(params, name);
		if (!text) return undefined;
		const amount = parse_amount(text, locale);
		if (amount === undefined) {
			issues.push({ field: name, message: 'Enter an amount' });
			return undefined;
		}
		// Whole amounts look the same in every locale, so the address can be shared.
		return Math.round(amount);
	};

	const values: SearchFilters['values'] = {};
	for (const facet of facet_names) {
		const chosen = [...new Set(params.getAll(facet).filter(Boolean))];
		if (chosen.length > 0) values[facet] = chosen.sort();
	}
	return {
		values,
		size_min: get_amount('size_min'),
		size_max: get_amount('size_max'),
		close_from: get_date(params, 'close_from', issues),
		close_to: get_date(params, 'close_to', issues),
	};
}

/** Adds filters to an address, without any that are empty */
export function add_filter_params(
	params: URLSearchParams,
	{ values, ...ranges }: SearchFilters,
): void {
	for (const facet of facet_names) {
		for (const value of values[facet] ?? []) params.append(facet, value);
	}
	for (const [name, value] of Object.entries(ranges)) {
		if (value !== undefined) params.set(name, String(value));
	}
}
