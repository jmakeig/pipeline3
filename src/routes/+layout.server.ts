import { get_time_zone } from '#lib/time_zone.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => ({
	participant: locals.participant,
	/** For showing dates and numbers */
	locale: locals.locale,
	time_zone: get_time_zone(cookies) ?? 'UTC',
});
