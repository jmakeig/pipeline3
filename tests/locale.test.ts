import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	format_currency,
	format_date,
	format_number,
	format_time_zone,
	parse_amount,
} from '../src/lib/format.ts';
import { get_locale } from '../src/lib/server/locale.ts';

test('finds the preferred locale', () => {
	for (const [header, locale] of [
		['de-CH,de;q=0.9,en;q=0.8', 'de-CH'],
		['en;q=0.5, fr-FR', 'fr-FR'],
		['*', 'en-US'],
		['not a language, en-GB;q=0.1', 'en-GB'],
		['fr;q=0', 'en-US'],
		['', 'en-US'],
		[null, 'en-US'],
	] as const) {
		assert.equal(get_locale(header), locale, String(header));
	}
});

test('time zones show their offset on a date', () => {
	const winter = new Date('2026-12-31T12:00Z');
	const summer = new Date('2026-07-01T12:00Z');
	for (const [time_zone, date, text] of [
		['America/New_York', winter, 'America/New York (UTC-05:00)'],
		['America/New_York', summer, 'America/New York (UTC-04:00)'],
		['Asia/Kolkata', winter, 'Asia/Kolkata (UTC+05:30)'],
		['UTC', winter, 'UTC (UTC+00:00)'],
	] as const) {
		assert.equal(format_time_zone(time_zone, date), text);
	}
});

test('formats dates and currency', () => {
	const date = new Date('2026-12-31T12:00Z');
	assert.equal(format_date(date, 'en-US', 'UTC'), 'Dec 31, 2026');
	assert.equal(format_date(date, 'en-GB', 'UTC'), '31 Dec 2026');
	assert.equal(format_date(date, 'de-DE', 'UTC'), '31.12.2026');
	assert.equal(format_currency(250_000, 'en-US'), '$250,000');
	assert.equal(format_currency(250_000, 'en-CA'), 'US$250,000');
	assert.equal(format_currency(1234.5, 'en-US'), '$1,234.50');
	assert.match(format_currency(250_000, 'de-DE'), /^250\.000\s\$$/);
});

test('reads amounts the way people write them', () => {
	for (const [locale, text, amount] of [
		['en-US', '250000', 250_000],
		['en-US', '$250,000', 250_000],
		['en-US', '1,234.56', 1234.56],
		['en-US', ' 250k ', 250_000],
		['en-US', '1.5M', 1_500_000],
		['en-US', '.5M', 500_000],
		['en-US', '0', 0],
		['de-DE', '250.000', 250_000],
		['de-DE', '1,5M', 1_500_000],
		['fr-FR', '250 000', 250_000],
		['de-CH', "250'000", 250_000],
		['en-IN', '4,50,000', 450_000],
		// Written for another locale, or not an amount
		['en-US', '1,5', undefined],
		['en-US', '250.000', undefined],
		['en-US', '1.234,56', undefined],
		['de-DE', '250,000', undefined],
		['de-DE', '1.5M', undefined],
		['en-US', '€5', undefined],
		['en-US', '-5', undefined],
		['en-US', 'a lot', undefined],
		['en-US', 'k', undefined],
		['en-US', '$', undefined],
		['en-US', '', undefined],
	] as const) {
		assert.equal(parse_amount(text, locale), amount, `${locale}: ${text}`);
	}
});

test('reads back every amount as it was shown', () => {
	const locales =
		'en-US en-GB en-CA en-IN de-DE de-CH de-AT fr-FR fr-CH es-ES es-MX it-IT pt-BR pt-PT nl-NL sv-SE nb-NO da-DK fi-FI pl-PL cs-CZ tr-TR ru-RU ja-JP ko-KR zh-CN hi-IN ar-EG fa-IR he-IL bn-BD th-TH';
	for (const locale of locales.split(' ')) {
		for (const amount of [0, 7.5, 1234.56, 12_345, 450_000, 987_654_321.01]) {
			for (const format of [format_number, format_currency]) {
				const text = format(amount, locale);
				assert.equal(parse_amount(text, locale), amount, `${locale}: ${text}`);
			}
		}
	}
});
