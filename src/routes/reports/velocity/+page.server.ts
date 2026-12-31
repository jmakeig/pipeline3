import { redirect } from '@sveltejs/kit';
import {
	compared_facets,
	get_velocity_params,
	parse_velocity,
	type VelocityParams,
} from '#lib/server/forms/velocity_form.ts';
import { api } from '#lib/server/index.ts';
import { get_time_zone } from '#lib/time_zone.ts';
import type { PageServerLoad } from './$types';

const path = '/reports/velocity';

function get_url(options: VelocityParams): string {
	const params = get_velocity_params(options);
	return params.size > 0 ? `${path}?${params}` : path;
}

export const load: PageServerLoad = async ({ url, locals, cookies }) => {
	const time_zone = get_time_zone(cookies) ?? 'UTC';
	const { options, issues } = parse_velocity(url.searchParams, {
		locale: locals.locale,
		time_zone,
	});
	// The filter form submits every field, even empty ones. This keeps the address short.
	if (
		issues.length === 0 &&
		get_velocity_params(options).toString() !== url.searchParams.toString()
	) {
		redirect(307, get_url(options));
	}

	const [{ facets, ...report }, choices, participants] = await Promise.all([
		api.get_velocity({ ...options, time_zone }),
		api.list_choices(),
		api.list_participants(),
	]);
	const { type: _, ...workload_facets } = facets;
	const full_cycle = report.steps.at(-1);
	return {
		path,
		options,
		issues,
		/** As entered, to show again if there's a problem */
		entered: Object.fromEntries(url.searchParams),
		...report,
		steps: report.steps.map((step) => ({
			...step,
			is_full_cycle: step === full_cycle,
			is_selected:
				step.from_stage === report.step.from_stage &&
				step.to_stage === report.step.to_stage,
			url: get_url({
				...options,
				step: step === full_cycle ? undefined : step,
			}),
		})),
		comparisons: compared_facets.map((name) => ({
			name,
			url: get_url({ ...options, compare_by: name }),
		})),
		facets: workload_facets,
		choices,
		participants,
	};
};
