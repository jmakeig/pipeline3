import type { Cookies } from '@sveltejs/kit';
import type { Session } from './api/session_api.ts';

const name = 'session';

// SvelteKit makes cookies unreadable by scripts, limits them to this site and, outside of
// development, sends them only over HTTPS.

export function get_session_token(cookies: Cookies): string | undefined {
	return cookies.get(name);
}

export function set_session_cookie(
	cookies: Cookies,
	{ token, expires_at }: Session,
): void {
	cookies.set(name, token, { path: '/', expires: expires_at });
}

export function delete_session_cookie(cookies: Cookies): void {
	cookies.delete(name, { path: '/' });
}
