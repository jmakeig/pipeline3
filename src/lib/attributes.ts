import { format_currency, format_day } from './format.ts';
import type {
	Choices,
	EventChanges,
	Participant,
	SetChange,
	StageChoice,
} from './server/api/pipeline_api.ts';

/** What people call each attribute, in the order to show them */
export const attribute_names: Record<keyof EventChanges, string> = {
	name: 'Name',
	label: 'Label',
	stage: 'Stage',
	size: 'Size',
	close_date: 'Close date',
	competitors: 'Competitors',
	source_environments: 'Source environments',
	segment: 'Segment',
	region: 'Region',
	industry: 'Industry',
	lifetime_value: 'Lifetime value',
	cohorts: 'Cohorts',
	owners: 'Owners',
	collaborators: 'Collaborators',
};

const is_attribute = (key: string): key is keyof EventChanges =>
	Object.hasOwn(attribute_names, key);

/** Every attribute, in the order to show them */
export const attribute_keys = Object.keys(attribute_names).filter(is_attribute);

/** What's needed to turn IDs into names and to write numbers and dates */
export interface AttributeContext {
	choices: Choices;
	participants: Participant[];
	locale: string;
}

/** The text for a value that isn't null, or for one member of a set */
export function describe_value(
	attribute: keyof EventChanges,
	value: string | number,
	{ choices, participants, locale }: AttributeContext,
): string {
	const lists: Partial<
		Record<keyof EventChanges, { id: string | number; name: string }[]>
	> = {
		stage: choices.stages,
		segment: choices.segments,
		region: choices.regions,
		industry: choices.industries,
		cohorts: choices.cohorts,
		competitors: choices.competitors,
		source_environments: choices.source_environments,
		owners: participants,
		collaborators: participants,
	};
	const list = lists[attribute];
	if (list) return list.find(({ id }) => id === value)?.name ?? String(value);
	if (attribute === 'close_date') return format_day(String(value), locale);
	return typeof value === 'number'
		? format_currency(value, locale)
		: String(value);
}

export function describe_stage(
	stage: number | null,
	stages: StageChoice[],
): string {
	const found = stages.find(({ id }) => id === stage);
	if (!found) return 'No stage yet';
	return found.is_active ? found.name : `${found.name} (inactive)`;
}

/** What an event changed, e.g. { name: 'Competitors', text: 'added Oracle' } */
export function describe_changes(
	changes: EventChanges,
	context: AttributeContext,
): { name: string; text: string }[] {
	return attribute_keys.flatMap((attribute) => {
		const name = attribute_names[attribute];
		const change: string | number | null | SetChange | undefined =
			changes[attribute];
		if (change === undefined) return [];
		if (change === null) return [{ name, text: 'cleared' }];
		if (typeof change !== 'object') {
			return [{ name, text: describe_value(attribute, change, context) }];
		}
		const describe = (verb: string, members: string[] = []) =>
			members.length > 0
				? `${verb} ${members
						.map((member) => describe_value(attribute, member, context))
						.join(', ')}`
				: '';
		const text = [
			describe('added', change.add),
			describe('removed', change.remove),
		]
			.filter(Boolean)
			.join('; ');
		return text ? [{ name, text }] : [];
	});
}
