export const default_locale = 'en-US';

/**
 * The preferred locale in an Accept-Language header, such as "de-CH,de;q=0.9,en;q=0.8". Browsers send
 * this with every request, so it also works without JavaScript and follows a change right away.
 */
export function get_locale(accept_language: string | null): string {
	const preferences = (accept_language ?? '')
		.split(',')
		.map((preference) => {
			const [tag = '', ...parameters] = preference
				.split(';')
				.map((part) => part.trim());
			const quality = parameters.find((part) => part.startsWith('q='));
			return { tag, quality: quality ? Number(quality.slice(2)) : 1 };
		})
		.filter(({ quality }) => quality > 0)
		.sort((a, b) => b.quality - a.quality);
	return preferences.map(({ tag }) => tag).find(is_supported) ?? default_locale;
}

function is_supported(tag: string): boolean {
	try {
		return Intl.NumberFormat.supportedLocalesOf(tag).length > 0;
	} catch {
		// Not a language tag, e.g. "*"
		return false;
	}
}
