import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { get_day } from '../src/lib/format.ts';
import type {
	DurationSummary,
	VelocityQuery,
	VelocityStep,
} from '../src/lib/server/api/pipeline_api.ts';
import {
	list_steps,
	measure_velocity,
	summarize_durations,
} from '../src/lib/server/api/velocity.ts';
import {
	get_velocity_params,
	parse_velocity,
} from '../src/lib/server/forms/velocity_form.ts';
import { create_test_api, type TestApi } from './test_api.ts';

const day = 24 * 60 * 60 * 1000;

let t: TestApi;
before(async () => {
	t = await create_test_api({ sample_data: true });
});
after(() => t.database.drop());

const get_velocity = (query: Partial<VelocityQuery> = {}) =>
	t.api.get_velocity({
		filters: { values: {} },
		compare_by: 'segment',
		time_zone: 'UTC',
		...query,
	});
const get_name = ({ from_stage, to_stage }: VelocityStep) =>
	`${from_stage}-${to_stage}`;
/** Median days, average days, and count */
const to_days = ({ median, average, count }: DurationSummary) => [
	median === null ? null : Math.round((median / day) * 100) / 100,
	average === null ? null : Math.round((average / day) * 100) / 100,
	count,
];

/*
 * Worked out by hand from db/seed.sql, given how many days ago each stage was entered:
 *
 *   Acme, Warehouse Modernization:  1 at 118, 2 at 109, 1 at 104, 2 at 99, 3 at 60
 *     1-2: 118 - 99 = 19 (first Qualify to last Refine)    2-3: 109 - 60 = 49 (first Refine)
 *   Globex, Customer 360:           1 at 72, 2 at 50, 3 at 30, 4 at 5
 *     1-2: 22    2-3: 20    3-4: 25
 *   Initech, Reporting Refresh:     1 at 195, 2 at 170, 3 at 140, 4 at 95, 5 at 70, 6 at 15
 *     1-2: 25    2-3: 30    3-4: 45    4-5: 25    5-6: 55    1-6: 180
 *
 * The others never got past their first stage.
 */
test('matches figures worked out by hand from the sample data', async () => {
	const report = await get_velocity();
	assert.deepEqual(
		Object.fromEntries(
			report.steps.map((step) => [get_name(step), to_days(step)]),
		),
		{
			'1-2': [22, 22, 3],
			'2-3': [30, 33, 3],
			'3-4': [35, 35, 2],
			'4-5': [25, 25, 1],
			'5-6': [55, 55, 1],
			'1-6': [180, 180, 1],
		},
	);
	assert.equal(get_name(report.step), '1-6');
	assert.equal(report.total, 6);
});

test('workloads in progress are separate, without inactive and live ones', async () => {
	const { in_progress } = await get_velocity();
	assert.deepEqual(
		in_progress.map(({ stage, workloads, ...summary }) => [
			stage,
			workloads.map(({ workload }) => workload.name),
			Math.round(summary.median! / day),
		]),
		[
			[1, ['Fraud Detection'], 38],
			[3, ['Warehouse Modernization'], 60],
			[4, ['Customer 360'], 5],
		],
	);
});

test('slices by attributes of the workload and its customer', async () => {
	const step = { from_stage: 1, to_stage: 2 };
	const { comparison, trend } = await get_velocity({ step });
	assert.deepEqual(
		Object.fromEntries(comparison.map((each) => [each.value, to_days(each)])),
		{
			enterprise: [19, 19, 1],
			corporate: [22, 22, 1],
			select: [25, 25, 1],
		},
	);
	assert.equal(
		trend.reduce((sum, { count }) => sum + count, 0),
		3,
	);

	const by_competitor = await get_velocity({ step, compare_by: 'competitor' });
	assert.deepEqual(
		Object.fromEntries(
			by_competitor.comparison.map((each) => [each.value, to_days(each)]),
		),
		{ snowflake: [22, 22, 1], '-': [22, 22, 2] },
	);

	const northam = await get_velocity({
		step,
		filters: { values: { region: ['northam'] } },
	});
	assert.deepEqual(to_days(northam.steps[0]!), [22, 22, 2]);
	assert.equal(northam.total, 4);
	assert.deepEqual(
		northam.in_progress.map(({ stage }) => stage),
		[1, 3],
	);
});

test('an earlier snapshot shows what was recorded by the end of that day', async () => {
	// Reporting Refresh was being implemented, Customer 360 was at Refine, and nothing was live.
	const as_of = get_day(new Date(Date.now() - 40 * day), 'UTC');
	const { steps, in_progress } = await get_velocity({ as_of });
	assert.deepEqual(
		Object.fromEntries(steps.map((step) => [get_name(step), step.count])),
		{ '1-2': 3, '2-3': 2, '3-4': 1, '4-5': 1, '5-6': 0, '1-6': 0 },
	);
	assert.deepEqual(to_days(steps.at(-1)!), [null, null, 0]);
	assert.deepEqual(
		in_progress.map(({ stage }) => stage),
		[2, 3, 5],
	);
	// It's the end of the day, not the time of day that it is now.
	const { milliseconds } = in_progress[0]!.workloads[0]!;
	assert.ok(milliseconds >= 10 * day && milliseconds < 11 * day);

	const before_anything = await get_velocity({ as_of: '2001-01-01' });
	assert.equal(before_anything.total, 0);
	assert.deepEqual(before_anything.trend, []);
});

test('an event that was just added is included', async () => {
	const { change } = await t.start_workload('Just now');
	await change({ stage: 5 });
	const { in_progress } = await get_velocity();
	assert.ok(
		in_progress
			.find(({ stage }) => stage === 5)
			?.workloads.some(({ workload }) => workload.customer.name === 'Just now'),
	);
});

test('the median and average of an odd, even, and empty number of durations', () => {
	assert.deepEqual(summarize_durations([100, 1, 4]), {
		count: 3,
		median: 4,
		average: 35,
	});
	assert.deepEqual(summarize_durations([10, 2, 4, 100]), {
		count: 4,
		median: 7,
		average: 29,
	});
	assert.deepEqual(summarize_durations([0]), {
		count: 1,
		median: 0,
		average: 0,
	});
	assert.deepEqual(summarize_durations([]), {
		count: 0,
		median: null,
		average: null,
	});
	assert.deepEqual(list_steps([1, 2]).map(get_name), ['1-2']);
	assert.deepEqual(list_steps([1, 2, 4]).map(get_name), ['1-2', '2-4', '1-4']);
});

function get_trend(time_zone: string, ...completed: [string, number][]) {
	const { trend } = measure_velocity(
		completed.map(([completed_at, days]) => ({
			values: {},
			durations: [
				{
					from_stage: 1,
					to_stage: 2,
					milliseconds: days * day,
					completed_at: new Date(completed_at),
				},
			],
		})),
		{
			active_stages: [1, 2],
			compare_by: 'segment',
			as_of: new Date('2026-08-15T00:00:00Z'),
			time_zone,
		},
	);
	return trend.map(({ year, quarter, median, count }) => [
		`${year} Q${quarter}`,
		median === null ? null : median / day,
		count,
	]);
}

test('the trend has a row for each quarter, even without workloads', () => {
	assert.deepEqual(
		get_trend(
			'UTC',
			['2025-12-31T23:59:59Z', 10],
			['2026-01-01T00:00:00Z', 20],
			['2026-03-31T12:00:00Z', 40],
			['2026-07-01T00:00:00Z', 5],
		),
		[
			['2025 Q4', 10, 1],
			['2026 Q1', 30, 2],
			['2026 Q2', null, 0],
			['2026 Q3', 5, 1],
		],
	);
	// In New York, it was still the quarter before.
	assert.deepEqual(get_trend('America/New_York', ['2026-07-01T00:00:00Z', 5]), [
		['2026 Q2', 5, 1],
		['2026 Q3', null, 0],
	]);
	// Only the last eight
	const long = get_trend('UTC', ['2020-01-01T00:00:00Z', 1]);
	assert.equal(long.length, 8);
	assert.equal(long[0]![0], '2024 Q4');
	assert.deepEqual(get_trend('UTC'), []);
});

test('the address of a report has only what isn’t a default', () => {
	const parse = (address: string) =>
		parse_velocity(new URLSearchParams(address), {
			locale: 'en-US',
			time_zone: 'UTC',
		});
	const { options, issues } = parse(
		'step=1-2&compare_by=segment&as_of=&type=customer&segment=smb&segment=enterprise&size_min=1M&size_max=',
	);
	assert.deepEqual(issues, []);
	assert.equal(
		get_velocity_params(options).toString(),
		'step=1-2&segment=enterprise&segment=smb&size_min=1000000',
	);
	assert.deepEqual(
		parse('as_of=9999-01-01').issues.map(({ field }) => field),
		['as_of'],
	);
	assert.deepEqual(
		parse('as_of=2026-02-30').issues.map(({ field }) => field),
		['as_of'],
	);
	assert.equal(
		get_velocity_params(parse('step=x&compare_by=x').options).toString(),
		'',
	);
});
