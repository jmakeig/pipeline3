import { get_day } from '../../format.ts';
import { unset, type FilterableEntity } from './facets.ts';
import type {
	ComparedFacet,
	DurationSummary,
	StageDuration,
	VelocityReport,
	VelocityStep,
} from './pipeline_api.ts';

// The figures of the velocity report, for any implementation to use

const quarters_shown = 8;

export interface MeasuredWorkload {
	values: FilterableEntity['values'];
	durations: StageDuration[];
}

export function summarize_durations(durations: number[]): DurationSummary {
	const sorted = durations.toSorted((a, b) => a - b);
	const count = sorted.length;
	if (count === 0) return { count, median: null, average: null };
	// With an even number, these are the two in the middle. Otherwise they're the same one.
	const lower = sorted[Math.floor((count - 1) / 2)]!;
	const upper = sorted[Math.floor(count / 2)]!;
	return {
		count,
		median: (lower + upper) / 2,
		average: sorted.reduce((sum, each) => sum + each, 0) / count,
	};
}

/** Every pair of neighbors, followed by the full cycle, given the active stages in order */
export function list_steps(active_stages: number[]): VelocityStep[] {
	const pairs = active_stages.slice(1).map((to_stage, index) => ({
		from_stage: active_stages[index]!,
		to_stage,
	}));
	// With only two stages, that pair is the full cycle.
	return pairs.length > 1
		? [
				...pairs,
				{ from_stage: active_stages[0]!, to_stage: active_stages.at(-1)! },
			]
		: pairs;
}

const is_same = (a: VelocityStep, b: VelocityStep) =>
	a.from_stage === b.from_stage && a.to_stage === b.to_stage;

export function measure_velocity(
	workloads: MeasuredWorkload[],
	{
		active_stages,
		step: requested_step,
		compare_by,
		as_of,
		time_zone,
	}: {
		active_stages: number[];
		step?: VelocityStep;
		compare_by: ComparedFacet;
		as_of: Date;
		time_zone: string;
	},
): Pick<VelocityReport, 'steps' | 'step' | 'trend' | 'comparison'> {
	const steps = list_steps(active_stages);
	const step =
		steps.find((each) => requested_step && is_same(each, requested_step)) ??
		steps.at(-1)!;

	/** Counted in quarters, so that they can be compared and added to */
	const get_quarter = (date: Date): number => {
		const [year, month] = get_day(date, time_zone).split('-').map(Number);
		return year! * 4 + Math.floor((month! - 1) / 3);
	};
	const by_quarter = new Map<number, number[]>();
	const by_value = new Map<string, number[]>();
	const add = <Key>(map: Map<Key, number[]>, key: Key, duration: number) => {
		const durations = map.get(key);
		if (durations) durations.push(duration);
		else map.set(key, [duration]);
	};
	for (const { values, durations } of workloads) {
		const duration = durations.find((each) => is_same(each, step));
		if (!duration) continue;
		add(by_quarter, get_quarter(duration.completed_at), duration.milliseconds);
		const compared = values[compare_by] ?? [];
		for (const value of compared.length > 0 ? new Set(compared) : [unset]) {
			add(by_value, value, duration.milliseconds);
		}
	}

	const last = get_quarter(as_of);
	const first = Math.max(
		last - quarters_shown + 1,
		Math.min(last, ...by_quarter.keys()),
	);
	const trend: VelocityReport['trend'] = [];
	for (let quarter = first; by_quarter.size > 0 && quarter <= last; quarter++) {
		trend.push({
			year: Math.floor(quarter / 4),
			quarter: (quarter % 4) + 1,
			...summarize_durations(by_quarter.get(quarter) ?? []),
		});
	}

	return {
		steps: steps.map((each) => ({
			...each,
			...summarize_durations(
				workloads.flatMap(({ durations }) =>
					durations
						.filter((duration) => is_same(duration, each))
						.map(({ milliseconds }) => milliseconds),
				),
			),
		})),
		step,
		trend,
		comparison: [...by_value].map(([value, durations]) => ({
			value,
			...summarize_durations(durations),
		})),
	};
}
