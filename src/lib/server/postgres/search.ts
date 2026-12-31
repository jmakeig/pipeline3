import type { PoolClient } from 'pg';
import { require_value } from '../../require_value.ts';
import { filter } from '../api/facets.ts';
import type {
	SearchQuery,
	SearchResult,
	SearchResults,
	WorkloadSummary,
} from '../api/pipeline_api.ts';
import { load_entities } from './entities.ts';
import { find_matches } from './matches.ts';
import { get_workload_summaries } from './summaries.ts';

export async function search(
	client: PoolClient,
	{ text, filters, page, page_size }: SearchQuery,
): Promise<SearchResults> {
	const { all, workloads_of } = await load_entities(client);

	const found = text.trim()
		? (
				await find_matches(client, {
					text,
					types: ['customer', 'workload'],
					is_best_first: true,
					comment: 'best',
					limit: null,
				})
			).flatMap(({ id, comment }) => {
				// Something could have been added since the first query.
				const candidate = all.get(id);
				return candidate ? [{ ...candidate, matched_comment: comment }] : [];
			})
		: [...all.values()].map((each) => ({ ...each, matched_comment: null }));

	const { matches, facets } = filter(found, filters);
	const shown = matches.slice((page - 1) * page_size, page * page_size);

	const summaries = new Map<string, WorkloadSummary>();
	for (const summary of await get_workload_summaries(
		client,
		shown.flatMap((match) =>
			match.type === 'workload'
				? [match.workload.id]
				: (workloads_of.get(match.customer.id) ?? []).map(({ id }) => id),
		),
	)) {
		summaries.set(summary.id, summary);
	}
	const get_summary = (id: string) =>
		require_value(summaries.get(id), `workload ${id}`);
	return {
		results: shown.map((match): SearchResult => {
			const { matched_comment } = match;
			if (match.type === 'workload') {
				const { id, size, close_date } = match.workload;
				return {
					type: 'workload',
					workload: get_summary(id),
					size,
					close_date,
					matched_comment,
				};
			}
			const { customer } = match;
			return {
				type: 'customer',
				customer,
				workloads: (workloads_of.get(customer.id) ?? []).map(({ id }) =>
					get_summary(id),
				),
				matched_comment,
			};
		}),
		total: matches.length,
		facets,
	};
}
