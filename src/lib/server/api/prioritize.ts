import type {
	PrioritizedWorkload,
	PriorityReason,
	Role,
	WorkloadSummary,
} from './pipeline_api.ts';

// The whole approach to deciding what to work on next. This is a first version that will be replaced,
// so nothing else knows how it works: it takes workloads and returns them in order, with reasons.

export interface PriorityCandidate {
	workload: WorkloadSummary;
	/** Whether the stage is an active one. A workload without a stage counts as active. */
	is_active: boolean;
	/** When it entered its current stage */
	stage_since: Date | null;
	size: number | null;
	/** A day, like "2026-12-31" */
	close_date: string | null;
	/** That of the participant the list is for */
	role: Role | null;
}

export interface PriorityContext {
	now: Date;
	/** The day it is for the participant, like "2026-12-31" */
	today: string;
	/** The last active stage, after which there's nothing left to do */
	final_stage: number;
}

/** From this stage on, the deal is signed, so its close date is no longer something to act on. */
const signed_stage = 5;

/** A workload that stays in a stage for this long, or longer, gets all of the points for that. */
const slow_stage_days = 90;

/** A close date this far away, or farther, gets no points. */
const distant_close_days = 90;

const day = 24 * 60 * 60 * 1000;

export function is_finished(
	{ is_active, workload }: PriorityCandidate,
	{ final_stage }: PriorityContext,
): boolean {
	return !is_active || workload.stage === final_stage;
}

/**
 * Puts the workloads to work on next first. Each measure adds from 0 to 1 point, so they all have
 * the same weight, and a missing value adds nothing. Finished workloads always come last.
 */
export function prioritize(
	candidates: PriorityCandidate[],
	context: PriorityContext,
): PrioritizedWorkload[] {
	const sizes = candidates
		.map(({ size }) => size)
		.filter((size) => size !== null)
		.sort((a, b) => a - b);

	return candidates
		.map((candidate) => {
			const finished = is_finished(candidate, context);
			const measures = [
				...(finished
					? []
					: [
							score_close_date(candidate, context),
							score_stage_duration(candidate, context),
						]),
				score_size(candidate, sizes),
			].filter((measure) => measure !== null);
			const score =
				measures.reduce((sum, { points }) => sum + points, 0) +
				(candidate.role ? 1 : 0);
			// Someone knows what they're working on themselves, so that's never the reason to show.
			const main = measures
				.filter(({ points }) => points > 0)
				.reduce<Measure | null>(
					(best, measure) =>
						best && best.points >= measure.points ? best : measure,
					null,
				);
			const { workload, stage_since, size, close_date, role } = candidate;
			return {
				workload,
				stage_since,
				size,
				close_date,
				role,
				is_finished: finished,
				score,
				reason: main?.reason ?? null,
			};
		})
		.sort(
			(a, b) =>
				Number(a.is_finished) - Number(b.is_finished) || b.score - a.score,
		);
}

interface Measure {
	points: number;
	reason: PriorityReason;
}

function score_close_date(
	{ close_date, workload }: PriorityCandidate,
	{ today }: PriorityContext,
): Measure | null {
	if (!close_date || (workload.stage ?? 0) >= signed_stage) return null;
	const days = Math.round((Date.parse(close_date) - Date.parse(today)) / day);
	return {
		// All that are overdue get the most.
		points: days < 0 ? 1 : Math.max(0, 1 - (days + 1) / distant_close_days),
		reason: { type: 'close_date', days },
	};
}

function score_stage_duration(
	{ stage_since, workload }: PriorityCandidate,
	{ now }: PriorityContext,
): Measure | null {
	if (!stage_since || workload.stage === null) return null;
	const days = Math.floor((now.getTime() - stage_since.getTime()) / day);
	return {
		points: Math.min(1, days / slow_stage_days),
		reason: { type: 'stage_duration', days, stage: workload.stage },
	};
}

/**
 * The share of workloads that aren't larger. Unlike the amount itself, one huge workload doesn't make
 * all of the others look small.
 */
function score_size(
	{ size }: PriorityCandidate,
	sizes: number[],
): Measure | null {
	if (!size) return null;
	const position = sizes.findLastIndex((other) => other <= size) + 1;
	return {
		points: position / sizes.length,
		reason: { type: 'size', amount: size },
	};
}
