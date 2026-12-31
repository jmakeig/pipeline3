import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { accumulate } from '../src/lib/server/api/accumulate.ts';
import { create_test_api, on, type TestApi } from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api({ sample_data: true });
});
after(() => t.database.drop());

test('lists events by valid time, with what they changed', async () => {
	const { workload, change } = await t.start_workload('Timeline');
	await change(
		{
			stage: 3,
			size: 1000.5,
			close_date: '2026-09-01',
			competitors: { add: ['snowflake', 'oracle'] },
		},
		on('2026-03-03'),
	);
	await change(
		{ size: null, competitors: { remove: ['oracle'] } },
		on('2026-04-04'),
	);
	// Logged last, but happened first
	await change({ stage: 1 }, on('2026-02-02'));

	const events = await t.api.list_events({ type: 'workload', id: workload });
	assert.deepEqual(
		events.map(({ changes }) => changes),
		[
			{ size: null, competitors: { add: [], remove: ['oracle'] } },
			{
				stage: 3,
				size: 1000.5,
				close_date: '2026-09-01',
				competitors: { add: ['oracle', 'snowflake'], remove: [] },
			},
			{ stage: 1 },
			{},
			{ owners: { add: [t.author], remove: [] } },
		],
	);
	const created = events.at(-1)!;
	assert.equal(created.is_system, true);
	assert.equal(created.author.name, 'Casey');
	assert.ok(created.valid_time instanceof Date);
	assert.deepEqual(
		await t.api.list_events({ type: 'customer', id: workload }),
		[],
	);
});

/** Sets have no order. */
const sort_members = (value: unknown) =>
	Array.isArray(value) ? value.toSorted() : value;

test('accumulating every event gives the current values', async () => {
	for (const label of ['acme-corp', 'globex', 'initech', 'umbrella-health']) {
		const customer = (await t.api.find_customer(label))!;
		const workloads = await t.api.list_workloads(customer.id);
		for (const [type, current] of [
			['customer', customer],
			...(await Promise.all(
				workloads.map(
					async ({ id }) => ['workload', await t.get_workload(id)] as const,
				),
			)),
		] as const) {
			const values: Record<string, unknown> = {
				...accumulate(await t.api.list_events({ type, id: current.id })),
			};
			for (const [attribute, value] of Object.entries(current)) {
				if (['id', 'customer_id', 'created_at'].includes(attribute)) continue;
				assert.deepEqual(
					sort_members(value),
					sort_members(values[attribute]),
					`${label} ${attribute}`,
				);
			}
		}
	}
});

test('a former label finds a customer until another one uses it', async () => {
	const { customer } = await t.start_workload('Old Name');
	const rename = (id: string, name: string, label: string) =>
		t.log({
			customer: { id },
			workload: null,
			customer_changes: { name, label },
		});
	await rename(customer, 'New Name', 'new-name');
	assert.equal((await t.api.find_customer('old-name'))?.label, 'new-name');
	assert.equal((await t.api.find_customer('new-name'))?.id, customer);

	const { customer: other } = await t.start_workload('Old Name');
	assert.equal((await t.api.find_customer('old-name'))?.id, other);
});

test('a former label finds a workload only of the same customer', async () => {
	const { customer, workload, change } = await t.start_workload('Relabeled');
	await change({ name: 'First', label: 'first' });
	await change({ label: 'second' });
	assert.equal((await t.api.find_workload(customer, 'first'))?.label, 'second');
	await change({ name: null });
	assert.equal((await t.api.find_workload(customer, 'second'))?.id, workload);
	const acme = await t.api.find_customer('acme-corp');
	assert.equal(await t.api.find_workload(acme!.id, 'first'), undefined);
});

test('lists what a participant is involved in', async () => {
	const jo = await t.api.find_participant('jo-lind');
	assert.ok(jo);
	assert.equal((await t.api.find_participant(jo.id))?.name, 'Jo Lind');
	assert.equal(await t.api.find_participant('nobody'), undefined);

	const { customers, workloads } = await t.api.get_participation(jo.id);
	assert.deepEqual(customers, []);
	assert.deepEqual(
		workloads.map(({ workload, role }) => [workload.name, role]),
		[['Warehouse Modernization', 'collaborator']],
	);
	const alex = await t.api.find_participant('alex-kim');
	const owned = await t.api.get_participation(alex!.id);
	assert.deepEqual(
		owned.customers.map(({ customer, role }) => [customer.name, role]),
		[['Acme Corp', 'owner']],
	);
});
