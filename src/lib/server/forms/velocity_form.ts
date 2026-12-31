import { get_day } from '../../format.ts';
import type {
	ComparedFacet,
	SearchFilters,
	VelocityStep,
} from '../api/pipeline_api.ts';
import type { Issue } from '../api/result.ts';
import { add_filter_params, get_date, parse_filters } from './filter_form.ts';

export interface VelocityParams {
	filters: SearchFilters;
	/** Undefined for the full cycle */
	step?: VelocityStep;
	compare_by: ComparedFacet;
	as_of?: string;
}

/** What workloads can be compared by, starting with the default */
export const compared_facets: ComparedFacet[] = [
	'segment',
	'region',
	'industry',
	'cohort',
	'owner',
	'competitor',
	'source_environment',
	'stage',
];

/** Reads the options of the report from its address. Anything that isn't valid is left out. */
export function parse_velocity(
	params: URLSearchParams,
	{ locale, time_zone }: { locale: string; time_zone: string },
): { options: VelocityParams; issues: Issue[] } {
	const issues: Issue[] = [];
	const filters = parse_filters(params, locale, issues);
	// The report is only about workloads.
	delete filters.values.type;

	let as_of = get_date(params, 'as_of', issues);
	if (as_of && as_of > get_day(new Date(), time_zone)) {
		issues.push({ field: 'as_of', message: 'Can’t be in the future' });
		as_of = undefined;
	}
	const step = /^(\d{1,4})-(\d{1,4})$/.exec(params.get('step') ?? '');
	return {
		options: {
			filters,
			step: step
				? { from_stage: Number(step[1]), to_stage: Number(step[2]) }
				: undefined,
			compare_by:
				compared_facets.find((name) => name === params.get('compare_by')) ??
				compared_facets[0]!,
			as_of,
		},
		issues,
	};
}

/** The one address for these options, without any defaults */
export function get_velocity_params({
	filters,
	step,
	compare_by,
	as_of,
}: VelocityParams): URLSearchParams {
	const params = new URLSearchParams();
	if (step) params.set('step', `${step.from_stage}-${step.to_stage}`);
	if (compare_by !== compared_facets[0]) params.set('compare_by', compare_by);
	if (as_of) params.set('as_of', as_of);
	add_filter_params(params, filters);
	return params;
}
