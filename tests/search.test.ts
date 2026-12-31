import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type {
	FacetName,
	SearchFilters,
	SearchResults,
} from '../src/lib/server/api/pipeline_api.ts';
import {
	get_search_params,
	parse_search,
} from '../src/lib/server/forms/search_form.ts';
import { create_test_api, type TestApi } from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api({ sample_data: true });
});
after(() => t.database.drop());

function search(
	text: string,
	values: SearchFilters['values'] = {},
	ranges: Omit<SearchFilters, 'values'> = {},
	page_size = 100,
	page = 1,
): Promise<SearchResults> {
	return t.api.search({
		text,
		filters: { values, ...ranges },
		page,
		page_size,
	});
}

/** Results as text, e.g. "Acme Corp" or "Acme Corp / Fraud Detection" */
const describe = ({ results }: SearchResults) =>
	results.map((result) =>
		result.type === 'customer'
			? result.customer.name
			: `${result.workload.customer.name} / ${result.workload.name}`,
	);
const count = ({ facets }: SearchResults, facet: FacetName) =>
	Object.fromEntries(facets[facet].map(({ value, count }) => [value, count]));

test('without text, lists each customer followed by its workloads', async () => {
	const found = await search('');
	assert.deepEqual(describe(found), [
		'Acme Corp',
		'Acme Corp / Fraud Detection',
		'Acme Corp / Warehouse Modernization',
		'Globex',
		'Globex / Customer 360',
		'Initech',
		'Initech / Reporting Refresh',
		'Initech / Warehouse Modernization',
		'Umbrella Health',
		'Umbrella Health / null',
	]);
	assert.equal(found.total, 10);
});

test('finds misspelled names, and a customer along with its workloads', async () => {
	const found = await search('umbrela');
	assert.equal(describe(found)[0], 'Umbrella Health');
	const [customer] = found.results;
	assert.ok(customer?.type === 'customer');
	assert.deepEqual(
		customer.workloads.map(({ name }) => name),
		[null],
	);
	assert.deepEqual(describe(await search('zzzzzz')), []);
});

test('shows the comment that matches best, even if the name matches too', async () => {
	const { customer, workload } = await t.start_workload('Narwhal Inc');
	for (const [comment, date] of [
		['Talked about the narwhal contract', '2026-05-01'],
		['Something about narwals', '2026-05-02'],
	] as const) {
		await t.log({
			customer: { id: customer },
			workload: { id: workload },
			comment,
			valid_time: { date },
		});
	}
	const { results } = await search('narwhal');
	const result = results.find(({ type }) => type === 'workload');
	assert.equal(result?.matched_comment, 'Talked about the narwhal contract');
	// Once each, although there's more than one match
	assert.equal(results.length, 2);
});

test('filters apply together, and any value within one', async () => {
	assert.deepEqual(describe(await search('', { stage: ['3', '4'] })), [
		'Acme Corp / Warehouse Modernization',
		'Globex / Customer 360',
	]);
	assert.deepEqual(
		describe(await search('', { stage: ['3', '4'], region: ['emea'] })),
		['Globex / Customer 360'],
	);
	// A workload has the region of its customer.
	assert.deepEqual(describe(await search('', { region: ['emea'] })), [
		'Globex',
		'Globex / Customer 360',
	]);
	assert.deepEqual(
		describe(await search('warehouse', { type: ['workload'], stage: ['90'] })),
		['Initech / Warehouse Modernization'],
	);
	assert.deepEqual(describe(await search('', { competitor: ['snowflake'] })), [
		'Globex / Customer 360',
	]);
});

test('finds what isn’t set', async () => {
	const found = describe(await search('', { stage: ['-'] }));
	assert.ok(found.includes('Umbrella Health / null'));
	// Customers don't have a stage at all, so this isn't about them.
	assert.ok(!found.includes('Umbrella Health'));
});

test('filters by ranges of size and close date', async () => {
	assert.deepEqual(
		describe(await search('', {}, { size_min: 150_000, size_max: 450_000 })),
		[
			'Acme Corp / Fraud Detection',
			'Acme Corp / Warehouse Modernization',
			'Initech / Reporting Refresh',
		],
	);
	const { close_date } = (await search('customer 360')).results.find(
		(result) => result.type === 'workload',
	)!;
	assert.deepEqual(
		describe(
			await search('', {}, { close_from: close_date!, close_to: close_date! }),
		),
		['Globex / Customer 360'],
	);
});

test('counts what each value would show, given the other filters', async () => {
	const found = await search('', {
		stage: ['3'],
		region: ['northam', 'latam'],
	});
	assert.equal(found.total, 1);
	// The other stages in these regions, not only the one that was chosen
	assert.deepEqual(count(found, 'stage'), {
		'1': 1,
		'3': 1,
		'6': 1,
		'90': 1,
	});
	// Something that was chosen stays in the list, so that it can be turned off.
	assert.deepEqual(count(found, 'region'), { latam: 0, northam: 1 });
	assert.deepEqual(count(found, 'type'), { workload: 1 });
});

test('returns one page at a time', async () => {
	const all = describe(await search('', { type: ['workload'] }));
	const second = await search('', { type: ['workload'] }, {}, 2, 2);
	assert.deepEqual(describe(second), all.slice(2, 4));
	assert.equal(second.total, all.length);
});

const parse = (query: string, locale = 'en-US') => {
	const { search: parsed, issues } = parse_search(
		new URLSearchParams(query),
		locale,
	);
	return {
		params: decodeURIComponent(get_search_params(parsed).toString()),
		issues: issues.map(({ field }) => field),
	};
};

test('a search has one address, whatever the form submitted', () => {
	const { params } = parse(
		'q=+fraud+&stage=4&stage=3&stage=3&size_min=250k&size_max=&close_from=&page=1&x=y',
	);
	assert.equal(params, 'q=fraud&stage=3&stage=4&size_min=250000');
	for (const locale of ['de-DE', 'fr-FR', 'ar-EG', 'en-US']) {
		assert.equal(parse(params, locale).params, params, locale);
	}
	assert.equal(parse('size_min=250.000', 'de-DE').params, 'size_min=250000');
	assert.equal(parse('page=2').params, 'page=2');
	assert.equal(parse('page=-2').params, '');
});

test('reports ranges that can’t be read, and leaves them out', () => {
	assert.deepEqual(parse('size_min=lots&close_to=2026-02-31&stage=1'), {
		params: 'stage=1',
		issues: ['size_min', 'close_to'],
	});
});
