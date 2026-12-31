import assert from 'node:assert/strict';
import { join } from 'node:path';
import { apply_changes, load_data } from '../scripts/schema_changes.ts';
import type {
	CreatedEvent,
	Customer,
	NewEvent,
	PipelineApi,
	Workload,
	WorkloadChanges,
} from '../src/lib/server/api/pipeline_api.ts';
import type { Result } from '../src/lib/server/api/result.ts';
import { create_postgres_api } from '../src/lib/server/postgres/postgres_api.ts';
import { create_test_database, type TestDatabase } from './test_database.ts';

export interface TestApi {
	api: PipelineApi;
	database: TestDatabase;
	/** The ID of a participant */
	author: string;
	get_customer(id: string): Promise<Customer>;
	get_workload(id: string, snapshot?: Date): Promise<Workload>;
	/** Creates an event with an author, comment, and time zone, unless they're specified. */
	try_log(
		event: Pick<NewEvent, 'customer' | 'workload'> & Partial<NewEvent>,
	): ReturnType<PipelineApi['create_event']>;
	/** The same, but the event must be valid */
	log(
		event: Pick<NewEvent, 'customer' | 'workload'> & Partial<NewEvent>,
	): Promise<CreatedEvent>;
	/** Creates a new customer and workload, and returns a function to log changes to the workload. */
	start_workload(name: string): Promise<{
		customer: string;
		workload: string;
		change(
			workload_changes: WorkloadChanges,
			valid_time?: NewEvent['valid_time'],
		): Promise<CreatedEvent>;
	}>;
}

/**
 * Sets up the API with an empty database. To run the same tests against another implementation, only
 * this function has to change.
 */
export async function create_test_api({
	sample_data = false,
} = {}): Promise<TestApi> {
	const database = await create_test_database();
	const client = await database.pool.connect();
	try {
		const directory = join(import.meta.dirname, '../db');
		await apply_changes(client, join(directory, 'changes'));
		await load_data(client, join(directory, 'reference_data.sql'));
		if (sample_data) await load_data(client, join(directory, 'seed.sql'));
	} finally {
		// Database settings only apply to new connections, so don't reuse this one.
		client.release(true);
	}
	const api = create_postgres_api(database.pool);
	const { id: author } = value_of(
		await api.create_participant({
			email: 'casey@example.com',
			name: 'Casey',
		}),
	);

	const try_log: TestApi['try_log'] = (event) =>
		api.create_event({
			author,
			comment: 'A comment',
			time_zone: 'UTC',
			...event,
		});
	const log: TestApi['log'] = async (event) => value_of(await try_log(event));

	return {
		api,
		database,
		author,
		try_log,
		log,
		async get_customer(id) {
			const customer = await api.get_customer(id);
			assert.ok(customer);
			return customer;
		},
		async get_workload(id, snapshot) {
			const workload = await api.get_workload(id, snapshot);
			assert.ok(workload);
			return workload;
		},
		async start_workload(name) {
			const created = await log({
				customer: { new: { name } },
				workload: { new: { name: null } },
				valid_time: { at: new Date('2025-01-01T00:00:00Z') },
			});
			const { customer_id: customer } = created;
			const workload = created.workload_id!;
			return {
				customer,
				workload,
				change: (workload_changes, valid_time) =>
					log({
						customer: { id: customer },
						workload: { id: workload },
						workload_changes,
						valid_time,
					}),
			};
		},
	};
}

export function on(date: string): { at: Date } {
	return { at: new Date(`${date}T12:00:00Z`) };
}

/** The value of a result that must be valid */
export function value_of<Value>(result: Result<Value, unknown>): Value {
	assert.ok(result.ok, JSON.stringify(result));
	return result.value;
}

/** Checks that these fields, and no others, have a problem. */
export function assert_issues(
	result: Result<unknown, unknown>,
	...fields: string[]
): void {
	assert.ok(!result.ok, `Expected a problem with ${fields.join(', ')}`);
	assert.deepEqual(
		result.issues.map(({ field }) => field),
		fields,
	);
}
