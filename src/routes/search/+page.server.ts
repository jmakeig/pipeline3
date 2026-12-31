import { load_search_page } from '#lib/server/search_page.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url, locals }) =>
	load_search_page('/search', url, locals.locale);
