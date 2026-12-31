import { redirect } from '@sveltejs/kit';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { UnavailableError } from '#lib/server/api/errors.ts';
import { sessions } from '#lib/server/index.ts';
import { get_locale } from '#lib/server/locale.ts';
import { get_session_token } from '#lib/server/session_cookie.ts';

const public_routes = ['/sign-in', '/sign-out'];

/** The rest of the app only knows who is signed in, not how they did it. */
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.locale = get_locale(
		event.request.headers.get('accept-language'),
	);

	const token = get_session_token(event.cookies);
	if (token) {
		event.locals.participant = await sessions.get_session_participant(token);
	}

	const is_public = public_routes.includes(event.route.id ?? '');
	if (!event.locals.participant && !is_public) {
		const { pathname, search } = event.url;
		const return_to = event.request.method === 'GET' ? pathname + search : '/';
		redirect(
			303,
			return_to === '/'
				? '/sign-in'
				: `/sign-in?${new URLSearchParams({ return_to })}`,
		);
	}
	return resolve(event);
};

export const handleError: HandleServerError = ({ kind, error }) => {
	if (kind !== 'unknown') return;
	console.error(error);
	if (error instanceof UnavailableError) {
		return {
			status: 503,
			message: 'Pipeline can’t reach its database. Try again in a minute.',
		};
	}
	return { message: 'Something went wrong' };
};
