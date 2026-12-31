import { error } from '@sveltejs/kit';
import { UnavailableError } from '#lib/server/api/errors.ts';
import { api } from '#lib/server/index.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	try {
		return { status: await api.get_status() };
	} catch (cause) {
		if (cause instanceof UnavailableError) {
			console.error(cause);
			error(503, cause.message);
		}
		throw cause;
	}
};
