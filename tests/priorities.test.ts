import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import {
	prioritize,
	type PriorityCandidate,
} from '../src/lib/server/api/prioritize.ts';
import { create_test_api, on, type TestApi } from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api({ sample_data: true });
});
after(() => t.database.drop());

const now = new Date('2026-06-30T12:00Z');
const context = { now, today: '2026-06-30', final_stage: 6 };

/** Prioritizes workloads that are only described by what matters for the test, by name. */
function rank(
	workloads: Record<
		string,
		Partial<PriorityCandidate> & { stage?: number | null }
	>,
) {
	return prioritize(
		Object.entries(workloads).map(([name, { stage = null, ...rest }]) => ({
			workload: {
				id: name,
				name,
				label: null,
				customer: { id: '', name: '', label: '' },
				stage,
				owners: [],
				started_at: now,
				latest_comment: null,
			},
			is_active: true,
			stage_since: null,
			size: null,
			close_date: null,
			role: null,
			...rest,
		})),
		context,
	);
}
const names = (...args: Parameters<typeof rank>) =>
	rank(...args).map(({ workload }) => workload.name);

test('overdue comes before closing soon, and that before later', () => {
	const workloads = {
		none: {},
		later: { stage: 1, close_date: '2026-09-01' },
		overdue: { stage: 1, close_date: '2026-06-29' },
		today: { stage: 1, close_date: '2026-06-30' },
		soon: { stage: 1, close_date: '2026-07-07' },
	};
	assert.deepEqual(names(workloads), [
		'overdue',
		'today',
		'soon',
		'later',
		'none',
	]);
	assert.deepEqual(
		rank(workloads).map(({ reason }) => reason),
		[
			{ type: 'close_date', days: -1 },
			{ type: 'close_date', days: 0 },
			{ type: 'close_date', days: 7 },
			{ type: 'close_date', days: 63 },
			null,
		],
	);
});

test('a close date no longer matters once the deal is signed', () => {
	const [item] = rank({ signed: { stage: 5, close_date: '2026-01-01' } });
	assert.equal(item?.score, 0);
});

test('a longer time in a stage and a larger size come first', () => {
	assert.deepEqual(
		names({
			new: { stage: 2, stage_since: new Date('2026-06-20T12:00Z') },
			slow: { stage: 2, stage_since: new Date('2026-05-01T12:00Z') },
		}),
		['slow', 'new'],
	);
	assert.deepEqual(
		names({ small: { size: 10 }, huge: { size: 1e9 }, medium: { size: 20 } }),
		['huge', 'medium', 'small'],
	);
});

test('every measure has the same weight', () => {
	const scores = rank({
		overdue: { stage: 1, close_date: '2026-01-01' },
		slow: { stage: 1, stage_since: new Date('2025-01-01') },
		large: { size: 100 },
		mine: { role: 'collaborator' },
	}).map(({ score }) => score);
	assert.deepEqual(scores, [1, 1, 1, 1]);
});

test('being involved moves a workload up, but isn’t the reason shown', () => {
	const [first] = rank({
		other: { size: 100 },
		mine: { size: 90, role: 'owner' },
	});
	assert.equal(first?.workload.name, 'mine');
	assert.deepEqual(first?.reason, { type: 'size', amount: 90 });
});

test('finished workloads always come last', () => {
	const long_ago = new Date('2025-01-01');
	assert.deepEqual(
		names({
			lost: { stage: 99, is_active: false, size: 100, role: 'owner' },
			live: { stage: 6, size: 90, role: 'owner', stage_since: long_ago },
			nothing: {},
		}),
		['nothing', 'lost', 'live'],
	);
});

async function list(participant: string, include_finished = false) {
	const { id } = (await t.api.find_participant(participant))!;
	return t.api.list_priorities({
		participant: id,
		time_zone: 'UTC',
		include_finished,
	});
}
const describe = (items: Awaited<ReturnType<typeof list>>) =>
	items.map(({ workload }) => `${workload.customer.name} / ${workload.name}`);

test('the sample data ranks sensibly', async () => {
	const priya = await list('priya-shah');
	assert.deepEqual(describe(priya), [
		'Globex / Customer 360',
		'Acme Corp / Warehouse Modernization',
		// Not Priya's, but its stage and size add up to more than being an owner does
		'Acme Corp / Fraud Detection',
		'Umbrella Health / null',
	]);
	assert.equal(priya[0]?.role, 'owner');
	assert.deepEqual(priya[0]?.reason, { type: 'close_date', days: 7 });

	// The same workloads in another order
	const sam = await list('sam-ortiz');
	assert.deepEqual(describe(sam).sort(), describe(priya).sort());
	assert.notDeepEqual(describe(sam), describe(priya));
});

test('inactive and live workloads are included only when asked for', async () => {
	assert.deepEqual(
		describe(await list('jo-lind', true))
			.slice(4)
			.sort(),
		['Initech / Reporting Refresh', 'Initech / Warehouse Modernization'],
	);
});

test('knows how long a workload has been in its current stage', async () => {
	const { workload, change } = await t.start_workload('Stage Since');
	await change({ stage: 1 }, on('2026-03-01'));
	await change({ stage: 2 }, on('2026-04-01'));
	await change({ size: 5 }, on('2026-05-01'));
	const items = await t.api.list_priorities({
		participant: t.author,
		time_zone: 'UTC',
	});
	const item = items.find((each) => each.workload.id === workload);
	assert.deepEqual(item?.stage_since, on('2026-04-01').at);
	assert.equal(item.size, 5);
	assert.equal(item.role, 'owner');
});
