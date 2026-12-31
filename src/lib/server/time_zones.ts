import { format_time_zone } from '#lib/format.ts';

const hour = 60 * 60 * 1000;

let time_zones: { id: string; name: string }[] = [];
let listed_hour = -1;

/**
 * Every time zone with its current offset. Working out all of the offsets takes a while, so this does
 * it at most once an hour, which is when daylight saving time can start or end.
 */
export function list_time_zones(): { id: string; name: string }[] {
	const now = new Date();
	const current_hour = Math.floor(now.getTime() / hour);
	if (current_hour !== listed_hour) {
		const ids = new Set(['UTC', ...Intl.supportedValuesOf('timeZone')]);
		time_zones = [...ids].map((id) => ({
			id,
			name: format_time_zone(id, now),
		}));
		listed_hour = current_hour;
	}
	return time_zones;
}
