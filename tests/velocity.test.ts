import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { create_test_api, on, type TestApi } from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api();
});
after(() => t.database.drop());

const day = 24 * 60 * 60 * 1000;

/** Days between stages, e.g. { '1-2': 19 }, after logging the stages in the order given */
async function get_days(
	name: string,
	stages: [date: string, stage: number | null][],
): Promise<Record<string, number>> {
	const { workload, change } = await t.start_workload(name);
	for (const [date, stage] of stages) await change({ stage }, on(date));
	return to_days(workload);
}

async function to_days(workload: string, snapshot?: Date) {
	const durations = await t.api.get_stage_durations(workload, snapshot);
	assert.ok(durations);
	return Object.fromEntries(
		durations.map(({ from_stage, to_stage, milliseconds }) => [
			`${from_stage}-${to_stage}`,
			milliseconds / day,
		]),
	);
}

test('moving back and forth counts: 19 days from Qualify to Refine', async () => {
	assert.deepEqual(
		await get_days('Rework', [
			['2026-01-01', 1],
			['2026-01-10', 2],
			['2026-01-15', 1],
			['2026-01-20', 2],
		]),
		{ '1-2': 19 },
	);
});

test('the full cycle is measured directly, not added up', async () => {
	assert.deepEqual(
		await get_days('Full cycle', [
			['2026-01-01', 1],
			['2026-01-10', 2],
			['2026-01-15', 1],
			['2026-01-20', 2],
			['2026-01-30', 3],
			['2026-02-09', 4],
			['2026-02-19', 5],
			['2026-03-01', 6],
		]),
		{ '1-2': 19, '1-6': 59, '2-3': 20, '3-4': 10, '4-5': 10, '5-6': 10 },
	);
});

test('a skipped stage has no duration', async () => {
	assert.deepEqual(
		await get_days('Skipped', [
			['2026-01-01', 1],
			['2026-01-11', 3],
			['2026-01-16', 4],
		]),
		{ '3-4': 5 },
	);
});

test('a negative duration counts as zero', async () => {
	assert.deepEqual(
		await get_days('Negative', [
			['2026-01-01', 1],
			['2026-01-11', 3],
			['2026-01-21', 2],
		]),
		{ '1-2': 20, '2-3': 0 },
	);
});

test('time spent in an inactive stage is included', async () => {
	assert.deepEqual(
		await get_days('Stalled', [
			['2026-01-01', 1],
			['2026-01-05', 90],
			['2026-03-06', 2],
		]),
		{ '1-2': 64 },
	);
});

test('moving to an inactive stage is not progress', async () => {
	assert.deepEqual(
		await get_days('Lost', [
			['2026-01-01', 1],
			['2026-01-05', 99],
		]),
		{},
	);
});

test('repeating the current stage is not a new occurrence', async () => {
	assert.deepEqual(
		await get_days('Repeated', [
			['2026-01-01', 1],
			['2026-01-05', 2],
			['2026-01-09', 2],
		]),
		{ '1-2': 4 },
	);
});

test('a workload without a stage has no history or durations', async () => {
	const { workload } = await t.start_workload('No stage');
	assert.deepEqual(await t.api.get_stage_history(workload), []);
	assert.deepEqual(await t.api.get_stage_durations(workload), []);
});

test('clearing the stage ends it, and setting it again is a new occurrence', async () => {
	assert.deepEqual(
		await get_days('Cleared', [
			['2026-01-01', 1],
			['2026-01-05', 2],
			['2026-01-06', null],
			['2026-01-09', 2],
		]),
		{ '1-2': 8 },
	);
});

test('changing what was effective on a date updates the durations', async () => {
	const { workload, change } = await t.start_workload('Restated');
	await change({ stage: 3 }, on('2026-11-01'));
	const wrong = await change({ stage: 4 }, on('2026-12-01'));
	await change({ stage: 5 }, on('2026-12-20'));
	assert.deepEqual(await to_days(workload), { '3-4': 30, '4-5': 19 });

	await change({ stage: 3 }, { same_as_event: wrong.workload_event_id! });
	await change({ stage: 4 }, on('2026-12-10'));
	assert.deepEqual(await to_days(workload), { '3-4': 39, '4-5': 10 });
	// What a report would have shown before that
	assert.deepEqual(await to_days(workload, wrong.system_time), { '3-4': 30 });
});

test('stages are measured by when they happened, whatever the order they were logged in', async () => {
	const { workload, change } = await t.start_workload('Out of order');
	await change({ stage: 3 }, on('2026-01-20'));
	await change({ stage: 1 }, on('2026-01-01'));
	await change({ stage: 2 }, on('2026-01-08'));
	assert.deepEqual(await to_days(workload), { '1-2': 7, '2-3': 12 });
	const history = await t.api.get_stage_history(workload);
	assert.ok(history);
	assert.deepEqual(history.at(-1), {
		stage: 3,
		entered_at: on('2026-01-20').at,
		left_at: null,
	});
	assert.deepEqual(history[0]?.left_at, on('2026-01-08').at);
});
