import { load_search_page } from '#lib/server/search_page.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url, locals }) => {
	const { results, ...data } = await load_search_page(
		'/customers',
		url,
		locals.locale,
		'customer',
	);
	return {
		...data,
		results: results.filter((result) => result.type === 'customer'),
	};
};
