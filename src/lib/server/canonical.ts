import { redirect } from '@sveltejs/kit';

/**
 * Redirects to the current address of something that was found by its ID or a former label. This is
 * temporary, because something else could use the label later.
 */
export function redirect_to_canonical(url: URL, path: string): void {
	if (url.pathname !== path) redirect(307, path + url.search);
}
