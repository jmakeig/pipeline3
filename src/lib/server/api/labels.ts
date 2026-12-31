const label_pattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const id_pattern = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function is_id(value: string): boolean {
	return id_pattern.test(value);
}

/** Labels and IDs are both used in URLs, so a label can't look like an ID. */
export function is_label(value: string): boolean {
	return label_pattern.test(value) && !is_id(value);
}

/**
 * Turns a name into a label, e.g. "Café & Co." into "cafe-co". The result is empty if the name has no
 * letters or digits that can be used in a label.
 */
export function to_label(name: string): string {
	return name
		.normalize('NFKD')
		.replace(/[\p{Mark}'’]/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}
