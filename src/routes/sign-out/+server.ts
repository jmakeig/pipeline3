import { redirect } from '@sveltejs/kit';
import { sessions } from '#lib/server/index.ts';
import {
	delete_session_cookie,
	get_session_token,
} from '#lib/server/session_cookie.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ cookies }) => {
	const token = get_session_token(cookies);
	if (token) await sessions.delete_session(token);
	delete_session_cookie(cookies);
	redirect(303, '/sign-in');
};
