// Everything here takes the locale, and dates also the time zone, instead of using the default. That
// way the server and the browser show the same text.

/** All amounts are in US dollars. The locale only decides how they're written. */
const currency = 'USD';

/** E.g. "Dec 31, 2026" or "31.12.2026" */
export function format_date(
	date: Date,
	locale: string,
	time_zone: string,
): string {
	return date.toLocaleDateString(locale, {
		dateStyle: 'medium',
		timeZone: time_zone,
	});
}

/** A day without a time, like "2026-12-31", which is the same in every time zone */
export function format_day(day: string, locale: string): string {
	return format_date(new Date(`${day}T00:00:00Z`), locale, 'UTC');
}

/** The day that a time falls on, like "2026-12-31" */
export function get_day(date: Date, time_zone: string): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: time_zone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
	}).formatToParts(date);
	const get = (type: string) => parts.find((part) => part.type === type)!.value;
	return `${get('year')}-${get('month')}-${get('day')}`;
}

/** E.g. "America/New York (UTC-05:00)". The offset is the one on this date, given daylight saving time. */
export function format_time_zone(time_zone: string, date: Date): string {
	const offset = new Intl.DateTimeFormat('en-US', {
		timeZone: time_zone,
		timeZoneName: 'longOffset',
	})
		.formatToParts(date)
		.find(({ type }) => type === 'timeZoneName')!
		.value.replace('GMT', '');
	return `${time_zone.replaceAll('_', ' ')} (UTC${offset || '+00:00'})`;
}

/** E.g. "250,000" or "250.000" */
export function format_number(number: number, locale: string): string {
	return number.toLocaleString(locale, { maximumFractionDigits: 2 });
}

/** E.g. "$250,000", "250.000 $", or "US$250,000" */
export function format_currency(amount: number, locale: string): string {
	return amount.toLocaleString(locale, {
		style: 'currency',
		currency,
		trailingZeroDisplay: 'stripIfInteger',
	});
}

/** How the locale writes the currency, e.g. "$" or "US$" */
export function get_currency_symbol(locale: string): string {
	return get_part(
		new Intl.NumberFormat(locale, { style: 'currency', currency }),
		0,
		'currency',
	)!;
}

function get_part(
	format: Intl.NumberFormat,
	number: number,
	type: Intl.NumberFormatPartTypes,
): string | undefined {
	return format.formatToParts(number).find((part) => part.type === type)?.value;
}

const multipliers: Record<string, number> = {
	'': 1,
	k: 1_000,
	m: 1_000_000,
	b: 1_000_000_000,
};

/** A pattern for any of these separators, including what people type instead of them */
function get_separator_pattern(separators: Set<string | undefined>): string {
	const patterns = [...separators]
		.filter((separator) => separator !== undefined)
		.map((separator) => {
			if (/\s/.test(separator)) return '\\s';
			if (/['’]/.test(separator)) return "['’]";
			return RegExp.escape(separator);
		});
	return patterns.length > 0 ? `(?:${patterns.join('|')})` : '(?!)';
}

/**
 * Reads an amount as it's written in the locale, such as "250,000", "$250,000", or "1.5M" in English
 * and "250.000" or "1,5M" in German. Undefined if it isn't one, or if it looks like it was written for
 * another locale. Guessing could be wrong by a factor of 1,000.
 */
export function parse_amount(text: string, locale: string): number | undefined {
	const format = new Intl.NumberFormat(locale, { useGrouping: true });
	const plain = new Intl.NumberFormat(locale, { useGrouping: false });
	// Some locales write currency with other separators, e.g. "1 234,5" but "$ 1.234,50" in Austria.
	const formats = [
		format,
		new Intl.NumberFormat(locale, { style: 'currency', currency }),
	];
	const decimals = new Set(
		formats.map((each) => get_part(each, 1.5, 'decimal')),
	);
	const groups = new Set(
		formats.map((each) => get_part(each, 1_234_567, 'group')),
	).difference(decimals);
	const group = get_separator_pattern(groups);
	const decimal = get_separator_pattern(decimals);

	// Not every locale uses the digits 0 to 9, but people everywhere can type them.
	let normalized = text.replace(/\p{Cf}/gu, '');
	for (let digit = 0; digit <= 9; digit++) {
		normalized = normalized.replaceAll(plain.format(digit), String(digit));
	}
	for (const symbol of [get_currency_symbol(locale), 'US$', currency, '$']) {
		const pattern = RegExp.escape(symbol.replace(/\p{Cf}/gu, ''));
		const without = normalized.replace(
			new RegExp(`^\\s*${pattern}|${pattern}\\s*$`, 'i'),
			'',
		);
		if (without !== normalized) {
			normalized = without;
			break;
		}
	}

	const match = new RegExp(
		// Groups can have two digits, as in "4,50,000" in India, except for the last one.
		`^(\\d{1,3}(?:${group}\\d{2,3})*${group}\\d{3}|\\d*)(?:${decimal}(\\d+))?\\s*([kmb]?)$`,
		'i',
	).exec(normalized.trim());
	if (!match) return undefined;
	const [, whole = '', fraction = '', suffix = ''] = match;
	if (!whole && !fraction) return undefined;
	if (!suffix && fraction.length > 2) return undefined;
	const amount =
		Number(`${whole.replace(/\D/g, '') || '0'}.${fraction || '0'}`) *
		multipliers[suffix.toLowerCase()]!;
	return Math.round(amount * 100) / 100;
}
