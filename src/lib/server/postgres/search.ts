import type { PoolClient } from 'pg';
import { filter, type FilterableEntity } from '../api/facets.ts';
import type {
	Customer,
	SearchQuery,
	SearchResult,
	SearchResults,
	Workload,
	WorkloadSummary,
} from '../api/pipeline_api.ts';
import { find_matches } from './matches.ts';
import { get_workload_summaries } from './summaries.ts';

type Candidate = FilterableEntity & { matched_comment: string | null } & (
		| { type: 'customer'; customer: Customer }
		| { type: 'workload'; workload: Workload }
	);

export async function search(
	client: PoolClient,
	{ text, filters, page, page_size }: SearchQuery,
): Promise<SearchResults> {
	// Each customer comes before its workloads. That's the order if there's no text.
	const { rows: customers } = await client.query<Customer>(
		`select customer as id, name, label, segment, region, industry,
				lifetime_value::float8, cohorts, owners::text[], collaborators::text[], created_at
			from pipeline.customer_current order by name collate "unicode"`,
	);
	const { rows: workloads } = await client.query<Workload>(
		`select workload as id, customer as customer_id, name, label, stage, size::float8,
				close_date::text, competitors, source_environments, owners::text[],
				collaborators::text[], created_at
			from pipeline.workload_current
			order by name collate "unicode" nulls last, created_at, workload`,
	);
	const workloads_of = Map.groupBy(workloads, ({ customer_id }) => customer_id);
	const all = new Map<string, Candidate>();
	for (const customer of customers) {
		const of_customer = {
			segment: to_list(customer.segment),
			region: to_list(customer.region),
			industry: to_list(customer.industry),
			cohort: customer.cohorts,
		};
		all.set(customer.id, {
			type: 'customer',
			customer,
			matched_comment: null,
			values: { ...of_customer, owner: customer.owners },
		});
		for (const workload of workloads_of.get(customer.id) ?? []) {
			all.set(workload.id, {
				type: 'workload',
				workload,
				matched_comment: null,
				values: {
					...of_customer,
					owner: workload.owners,
					stage: to_list(workload.stage),
					competitor: workload.competitors,
					source_environment: workload.source_environments,
				},
				size: workload.size,
				close_date: workload.close_date,
			});
		}
	}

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
		: [...all.values()];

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
	return {
		results: shown.map((match): SearchResult => {
			const { matched_comment } = match;
			if (match.type === 'workload') {
				const { id, size, close_date } = match.workload;
				return {
					type: 'workload',
					workload: summaries.get(id)!,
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
					summaries.get(id)!,
				),
				matched_comment,
			};
		}),
		total: matches.length,
		facets,
	};
}

function to_list(value: string | number | null): string[] {
	return value === null ? [] : [String(value)];
}
