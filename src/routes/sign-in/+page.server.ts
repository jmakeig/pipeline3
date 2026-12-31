import { error, fail, redirect } from '@sveltejs/kit';
import { dev } from '$app/env';
import { api, sessions } from '#lib/server/index.ts';
import {
	get_session_token,
	set_session_cookie,
} from '#lib/server/session_cookie.ts';
import type { Actions, PageServerLoad } from './$types';

// Until there's Google sign-in, this page lets anyone choose who to be, without a password. `dev` is
// set when the app is built, so no setting can turn this on in staging or production.
function check_development(): void {
	if (!dev) error(404);
}

/** Where to go after signing in. Only allows pages of this app, because it comes from the URL. */
function get_return_path(url: URL): string {
	const return_to = URL.parse(url.searchParams.get('return_to') ?? '/', url);
	return return_to?.origin === url.origin
		? return_to.pathname + return_to.search
		: '/';
}

export const load: PageServerLoad = async () => {
	check_development();
	return { participants: await api.list_participants() };
};

export const actions: Actions = {
	default: async ({ request, cookies, url }) => {
		check_development();
		const participant = String((await request.formData()).get('participant'));
		const result = await sessions.create_session({ participant });
		if (!result.ok) return fail(400, { issues: result.issues });

		const previous_token = get_session_token(cookies);
		if (previous_token) await sessions.delete_session(previous_token);
		set_session_cookie(cookies, result.value);
		redirect(303, get_return_path(url));
	},
};
