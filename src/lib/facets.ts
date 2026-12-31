import type {
	Choices,
	FacetName,
	Participant,
} from '#lib/server/api/pipeline_api.ts';

export interface FacetChoices {
	name: FacetName;
	title: string;
	options: { value: string; text: string }[];
}

/** Everything to filter by, with the values of each in the order to show them */
export function list_facet_choices(
	choices: Choices,
	participants: Participant[],
): FacetChoices[] {
	const all: [FacetName, string, { id: string | number; name: string }[]][] = [
		[
			'type',
			'Show',
			[
				{ id: 'customer', name: 'Customers' },
				{ id: 'workload', name: 'Workloads' },
			],
		],
		['stage', 'Stage', choices.stages],
		['owner', 'Owner', participants],
		['segment', 'Segment', choices.segments],
		['region', 'Region', choices.regions],
		['industry', 'Industry', choices.industries],
		['cohort', 'Cohort', choices.cohorts],
		['competitor', 'Competitor', choices.competitors],
		['source_environment', 'Source environment', choices.source_environments],
	];
	return all.map(([name, title, list]) => ({
		name,
		title,
		options: [...list, { id: '-', name: 'Not set' }].map((choice) => ({
			value: String(choice.id),
			text: choice.name,
		})),
	}));
}
