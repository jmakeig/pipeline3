import type { Cookies } from '@sveltejs/kit';

// The browser knows its time zone, but only tells the server through this cookie.

export const time_zone_cookie = 'time_zone';
export const time_zone_cookie_max_age = 365 * 24 * 60 * 60;

/** Null if the browser hasn't told the server yet, e.g. because JavaScript is turned off */
export function get_time_zone(cookies: Cookies): string | null {
	const time_zone = cookies.get(time_zone_cookie);
	if (!time_zone) return null;
	try {
		new Intl.DateTimeFormat('en', { timeZone: time_zone });
		return time_zone;
	} catch {
		return null;
	}
}
