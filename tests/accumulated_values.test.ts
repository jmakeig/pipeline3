import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import {
	assert_issues,
	create_test_api,
	on,
	type TestApi,
} from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api();
});
after(() => t.database.drop());

test('an entry logged late fills in the history without changing the current value', async () => {
	const { workload, change } = await t.start_workload('Late entry');
	await change({ stage: 4 }, on('2026-06-08'));
	await change({ stage: 3 }, on('2026-06-05'));
	assert.equal((await t.get_workload(workload)).stage, 4);
	assert.deepEqual(
		(await t.api.get_stage_history(workload))?.map(({ stage }) => stage),
		[3, 4],
	);
});

test('the last one recorded applies when events have the same valid time', async () => {
	const { workload, change } = await t.start_workload('Tie');
	await change({ size: 100 }, on('2026-06-05'));
	await change({ size: 200 }, on('2026-06-05'));
	assert.equal((await t.get_workload(workload)).size, 200);
});

test('clearing a value differs from not mentioning it', async () => {
	const { workload, change } = await t.start_workload('Clearing');
	await change({ size: 100, close_date: '2026-12-01' }, on('2026-06-05'));
	await change({ size: null }, on('2026-06-06'));
	const { size, close_date } = await t.get_workload(workload);
	assert.equal(size, null);
	assert.equal(close_date, '2026-12-01');
});

test('a late entry adds to a set without dropping the other members', async () => {
	const { workload, change } = await t.start_workload('Sets');
	await change({ competitors: { add: ['oracle'] } }, on('2026-12-01'));
	await change({ competitors: { add: ['snowflake'] } }, on('2026-12-10'));
	await change({ competitors: { add: ['databricks'] } }, on('2026-12-05'));
	const get = async () => (await t.get_workload(workload)).competitors;
	assert.deepEqual(await get(), ['databricks', 'oracle', 'snowflake']);

	await change({ competitors: { remove: ['oracle'] } }, on('2026-12-11'));
	// Oracle was removed after this, so it stays removed.
	await change({ competitors: { add: ['oracle'] } }, on('2026-12-02'));
	assert.deepEqual(await get(), ['databricks', 'snowflake']);
});

test('a snapshot uses only what was recorded by then', async () => {
	const { workload, change } = await t.start_workload('Snapshot');
	const first = await change({ stage: 1 }, on('2026-06-05'));
	await wait(5);
	await change({ stage: 2 }, on('2026-06-06'));
	const get = async (snapshot?: Date) =>
		(await t.get_workload(workload, snapshot)).stage;
	assert.equal(await get(first.system_time), 1);
	assert.equal(await get(), 2);
});

test('events for an earlier day go after the others from that day, unless moved', async () => {
	const { customer, workload, change } = await t.start_workload('Order');
	const date = '2026-06-05';
	const first = await change({ stage: 1 }, { date });
	const last = await change({ stage: 3 }, { date });
	const moved = await change(
		{ stage: 2 },
		{ date, before_event: last.workload_event_id! },
	);
	assert.ok(first.valid_time < moved.valid_time);
	assert.ok(moved.valid_time < last.valid_time);
	assert.deepEqual(
		(await t.api.get_stage_history(workload))?.map(({ stage }) => stage),
		[1, 2, 3],
	);
	assert_issues(
		await t.try_log({
			customer: { id: customer },
			workload: { id: workload },
			valid_time: {
				date: '2026-06-04',
				before_event: last.workload_event_id!,
			},
		}),
		'valid_time',
	);
});

test('many events fit in one day, in order', async () => {
	const { change } = await t.start_workload('Busy day');
	const valid_time = { date: '2026-06-05' };
	await change({ size: 0 }, { at: new Date('2026-06-05T23:59:30Z') });
	let previous = 0;
	for (let size = 1; size <= 10; size++) {
		const event = await change({ size }, valid_time);
		assert.ok(event.valid_time.getTime() > previous);
		assert.ok(event.valid_time < new Date('2026-06-06T00:00:00Z'));
		previous = event.valid_time.getTime();
	}
});

test('a day starts and ends in the time zone of the author', async () => {
	const { customer, workload } = await t.start_workload('Time zones');
	const { valid_time } = await t.log({
		customer: { id: customer },
		workload: { id: workload },
		valid_time: { date: '2026-01-15' },
		time_zone: 'Asia/Tokyo',
	});
	assert.equal(valid_time.toISOString(), '2026-01-15T03:00:00.000Z');
});
