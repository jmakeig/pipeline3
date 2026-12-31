import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { NewEvent } from '../src/lib/server/api/pipeline_api.ts';
import {
	assert_issues,
	create_test_api,
	on,
	value_of,
	type TestApi,
} from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api();
});
after(() => t.database.drop());

test('a new customer gets one unnamed workload, both owned by the author', async () => {
	const created = await t.log({
		customer: { new: { name: ' Café & Co. ' } },
		workload: null,
		customer_changes: { segment: 'smb' },
	});
	const customer = await t.get_customer(created.customer_id);
	assert.equal(customer.name, 'Café & Co.');
	assert.equal(customer.label, 'cafe-co');
	assert.equal(customer.segment, 'smb');
	assert.equal(customer.region, null);
	assert.deepEqual(customer.owners, [t.author]);
	assert.deepEqual(customer.collaborators, []);

	assert.equal(created.workload_event_id, null);
	const workload = await t.get_workload(created.workload_id!);
	assert.equal(workload.customer_id, created.customer_id);
	assert.equal(workload.name, null);
	assert.equal(workload.label, null);
	assert.equal(workload.stage, null);
	assert.deepEqual(workload.owners, [t.author]);
});

test('creates a customer, a named workload, and both events together', async () => {
	const created = await t.log({
		customer: { new: { name: 'Both' } },
		workload: { new: { name: 'Data Lake' } },
		customer_changes: { region: 'emea' },
		workload_changes: { stage: 1, size: 5000.5, close_date: '2027-02-28' },
	});
	assert.ok(created.customer_event_id && created.workload_event_id);
	assert.equal((await t.get_customer(created.customer_id)).region, 'emea');
	const workload = await t.get_workload(created.workload_id!);
	assert.equal(workload.label, 'data-lake');
	assert.equal(workload.stage, 1);
	assert.equal(workload.size, 5000.5);
	assert.equal(workload.close_date, '2027-02-28');
});

test('leaves nothing behind when saving fails partway through', async () => {
	await t.start_workload('Taken');
	const { customer } = await t.start_workload('Partway');
	// The database finds the duplicate only when the name is stored, after the event was added.
	assert_issues(
		await t.try_log({
			customer: { id: customer },
			workload: null,
			customer_changes: { name: 'Taken', segment: 'smb' },
		}),
		'customer_changes.name',
	);
	const { name, segment } = await t.get_customer(customer);
	assert.deepEqual([name, segment], ['Partway', null]);
});

test('leaves nothing behind when the input has an issue', async () => {
	const event = {
		customer: { new: { name: 'Rollback' } },
		workload: { new: { name: 'First' } },
	};
	assert_issues(
		await t.try_log({ ...event, workload_changes: { stage: 7 } }),
		'workload_changes.stage',
	);
	// It would be rejected if the first attempt had left the customer behind.
	await t.log(event);
});

test('customer names and labels are unique, ignoring case', async () => {
	await t.log({ customer: { new: { name: 'Unique Inc' } }, workload: null });
	assert_issues(
		await t.try_log({
			customer: { new: { name: 'UNIQUE inc' } },
			workload: null,
		}),
		'customer.name',
	);
	assert_issues(
		await t.try_log({
			customer: { new: { name: 'Different', label: 'unique-inc' } },
			workload: null,
		}),
		'customer.label',
	);
});

test('only one of two people creating the same customer at once succeeds', async () => {
	const results = await Promise.all(
		[1, 2].map(() =>
			t.try_log({ customer: { new: { name: 'Race' } }, workload: null }),
		),
	);
	const rejected = results.filter(({ ok }) => !ok);
	assert.equal(rejected.length, 1);
	assert_issues(rejected[0]!, 'customer.name');
});

test('workload names are unique only within their customer', async () => {
	const [one, two] = await Promise.all([
		t.start_workload('Workloads One'),
		t.start_workload('Workloads Two'),
	]);
	const workload = { new: { name: 'Modernization' } };
	await t.log({ customer: { id: one.customer }, workload });
	await t.log({ customer: { id: two.customer }, workload });
	assert_issues(
		await t.try_log({ customer: { id: one.customer }, workload }),
		'workload.name',
	);
	// There can be many without a name.
	await t.log({
		customer: { id: one.customer },
		workload: { new: { name: null } },
	});
	await t.log({
		customer: { id: one.customer },
		workload: { new: { name: null } },
	});
});

test('a workload must belong to the customer', async () => {
	const [one, two] = await Promise.all([
		t.start_workload('Owner One'),
		t.start_workload('Owner Two'),
	]);
	assert_issues(
		await t.try_log({
			customer: { id: one.customer },
			workload: { id: two.workload },
		}),
		'workload',
	);
	assert_issues(
		await t.try_log({ customer: { id: randomUUID() }, workload: null }),
		'customer',
	);
	assert.equal(await t.api.get_customer('not-an-id'), undefined);
	assert.equal(await t.api.get_workload(randomUUID()), undefined);
});

test('naming a workload gives it a label, and renaming it keeps the label', async () => {
	const { workload, change } = await t.start_workload('Naming');
	await change({ name: 'Data Platform' }, on('2026-01-10'));
	await change({ name: 'Analytics Platform' }, on('2026-02-10'));
	let { name, label } = await t.get_workload(workload);
	assert.deepEqual([name, label], ['Analytics Platform', 'data-platform']);

	await change({ name: null });
	({ name, label } = await t.get_workload(workload));
	assert.deepEqual([name, label], [null, null]);
});

test('a rename logged late does not replace a newer name', async () => {
	const { customer } = await t.start_workload('Original');
	const rename = (name: string, label: string, date: string) =>
		t.log({
			customer: { id: customer },
			workload: null,
			customer_changes: { name, label },
			valid_time: on(date),
		});
	await rename('Newest', 'newest', '2026-03-01');
	await rename('Older', 'older', '2026-02-01');
	assert.equal((await t.get_customer(customer)).name, 'Newest');

	// The names that are checked for uniqueness are the current ones, so the others are available.
	await t.log({ customer: { new: { name: 'Older' } }, workload: null });
	await t.log({ customer: { new: { name: 'Original' } }, workload: null });
	assert_issues(
		await t.try_log({ customer: { new: { name: 'Newest' } }, workload: null }),
		'customer.name',
	);
});

test('the author becomes a collaborator only when asked to', async () => {
	const { workload, customer, change } = await t.start_workload('Collaborate');
	await change({ stage: 1 });
	assert.deepEqual((await t.get_workload(workload)).collaborators, []);
	await t.log({
		customer: { id: customer },
		workload: { id: workload },
		add_author_as_collaborator: true,
	});
	assert.deepEqual((await t.get_workload(workload)).collaborators, [t.author]);
	assert.deepEqual((await t.get_customer(customer)).collaborators, []);
});

test('rejects input that breaks a rule', async () => {
	const { customer, workload } = await t.start_workload('Rules');
	const cases: [string, Partial<NewEvent>][] = [
		['comment', { comment: '  ' }],
		['time_zone', { time_zone: 'Mars/Olympus' }],
		['valid_time', { valid_time: { date: '2026-02-30' } }],
		['valid_time', { valid_time: { date: '2999-01-01' } }],
		['author', { author: randomUUID() }],
		['workload_changes.stage', { workload_changes: { stage: 7 } }],
		['workload_changes.size', { workload_changes: { size: -1 } }],
		[
			'workload_changes.close_date',
			{ workload_changes: { close_date: 'soon' } },
		],
		[
			'workload_changes.competitors',
			{ workload_changes: { competitors: { add: ['nobody'] } } },
		],
		[
			'workload_changes.owners',
			{ workload_changes: { owners: { add: [randomUUID()] } } },
		],
		['customer_changes.name', { customer_changes: { name: ' ' } }],
		['customer_changes.segment', { customer_changes: { segment: 'huge' } }],
		[
			// It would be confused with an ID in a URL.
			'customer_changes.label',
			{ customer_changes: { label: randomUUID() } },
		],
		['workload_changes', { workload: null, workload_changes: { stage: 1 } }],
	];
	for (const [field, event] of cases) {
		assert_issues(
			await t.try_log({
				customer: { id: customer },
				workload: { id: workload },
				...event,
			}),
			field,
		);
	}
	assert_issues(
		await t.try_log({ customer: { new: { name: '日本' } }, workload: null }),
		'customer.label',
	);
});

test('returns every problem at once, along with the input', async () => {
	const { customer, workload } = await t.start_workload('Several');
	const event: NewEvent = {
		author: t.author,
		customer: { id: customer },
		workload: { id: workload },
		comment: '',
		time_zone: 'UTC',
		workload_changes: { size: -1, close_date: 'soon' },
	};
	const result = await t.api.create_event(event);
	assert_issues(
		result,
		'comment',
		'workload_changes.close_date',
		'workload_changes.size',
	);
	assert.ok(!result.ok);
	assert.equal(result.input, event);

	// These can only be checked with the database.
	assert_issues(
		await t.try_log({
			customer: { id: customer },
			workload: { id: workload },
			valid_time: { date: '2999-01-01' },
			customer_changes: { segment: 'huge' },
			workload_changes: { stage: 7 },
		}),
		'customer_changes.segment',
		'workload_changes.stage',
		'valid_time',
	);
});

test('attributes without a value are null, never undefined', async () => {
	const { customer, workload } = await t.start_workload('Nulls');
	const { segment, region, industry, lifetime_value } =
		await t.get_customer(customer);
	assert.deepEqual(
		{ segment, region, industry, lifetime_value },
		{ segment: null, region: null, industry: null, lifetime_value: null },
	);
	const { name, label, stage, size, close_date } =
		await t.get_workload(workload);
	assert.deepEqual(
		{ name, label, stage, size, close_date },
		{ name: null, label: null, stage: null, size: null, close_date: null },
	);
});

test('returns the event as it was saved', async () => {
	const { customer, workload } = await t.start_workload('Saved');
	const saved = await t.log({
		customer: { id: customer },
		workload: { id: workload },
		comment: '  Spoke to the CFO ',
	});
	assert.equal(saved.comment, 'Spoke to the CFO');
	assert.equal(saved.workload_id, workload);
	assert.ok(saved.workload_event_id);
});

test('a retired value can be removed but not chosen', async () => {
	const { customer, workload, change } = await t.start_workload('Retired');
	await change({ competitors: { add: ['oracle'] } });
	await t.database.pool.query(
		`update pipeline.competitor set is_retired = true where competitor = 'oracle'`,
	);
	assert.deepEqual((await t.get_workload(workload)).competitors, ['oracle']);
	assert_issues(
		await t.try_log({
			customer: { id: customer },
			workload: { id: workload },
			workload_changes: { competitors: { add: ['oracle'] } },
		}),
		'workload_changes.competitors',
	);
	await change({ competitors: { remove: ['oracle'] } });
	assert.deepEqual((await t.get_workload(workload)).competitors, []);
});

test('participants get a label from their email', async () => {
	const participant = value_of(
		await t.api.create_participant({
			email: 'Jane.Doe@Example.com',
			name: 'Jane Doe',
		}),
	);
	assert.equal(participant.email, 'jane.doe@example.com');
	assert.equal(participant.label, 'jane-doe');
	assert_issues(
		await t.api.create_participant({
			email: 'jane.doe@partner.test',
			name: 'Jane',
		}),
		'label',
	);
});
