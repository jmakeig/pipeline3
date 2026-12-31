import type { PoolClient } from 'pg';
import type { FilterableEntity } from '../api/facets.ts';
import type { Customer, Workload } from '../api/pipeline_api.ts';

export type Entity = FilterableEntity &
	(
		| { type: 'customer'; customer: Customer }
		| { type: 'workload'; workload: Workload }
	);

/** Every customer and workload by ID, with what they can be filtered by, as of a snapshot */
export async function load_entities(
	client: PoolClient,
	snapshot = 'infinity',
): Promise<{
	all: Map<string, Entity>;
	/** By the ID of the customer */
	workloads_of: Map<string, Workload[]>;
}> {
	// Each customer comes before its workloads. That's the order if there's no text.
	const { rows: customers } = await client.query<Customer>(
		`select customer as id, name, label, segment, region, industry,
				lifetime_value::float8, cohorts, owners::text[], collaborators::text[], created_at
			from pipeline.customer_at($1) order by name collate "unicode"`,
		[snapshot],
	);
	const { rows: workloads } = await client.query<Workload>(
		`select workload as id, customer as customer_id, name, label, stage, size::float8,
				close_date::text, competitors, source_environments, owners::text[],
				collaborators::text[], created_at
			from pipeline.workload_at($1)
			order by name collate "unicode" nulls last, created_at, workload`,
		[snapshot],
	);
	const workloads_of = Map.groupBy(workloads, ({ customer_id }) => customer_id);
	const all = new Map<string, Entity>();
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
			values: { ...of_customer, owner: customer.owners },
		});
		for (const workload of workloads_of.get(customer.id) ?? []) {
			all.set(workload.id, {
				type: 'workload',
				workload,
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
	return { all, workloads_of };
}

function to_list(value: string | number | null): string[] {
	return value === null ? [] : [String(value)];
}
