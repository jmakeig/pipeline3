import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { SuggestionQuery } from '../src/lib/server/api/pipeline_api.ts';
import { create_test_api, type TestApi } from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api({ sample_data: true });
});
after(() => t.database.drop());

const workload_first: SuggestionQuery['types'] = ['workload', 'customer'];

/** Suggestions as text, e.g. "Acme Corp" or "Acme Corp / Fraud Detection" */
async function suggest(
	text: string,
	options: Partial<SuggestionQuery> = {},
): Promise<string[]> {
	const suggestions = await t.api.suggest({
		text,
		types: workload_first,
		...options,
	});
	return suggestions.map((suggestion) =>
		suggestion.type === 'customer'
			? suggestion.customer.name
			: `${suggestion.workload.customer.name} / ${suggestion.workload.name}`,
	);
}

test('finds names while they are being typed', async () => {
	assert.deepEqual((await suggest('fr'))[0], 'Acme Corp / Fraud Detection');
	assert.deepEqual(
		(await suggest('fraud det'))[0],
		'Acme Corp / Fraud Detection',
	);
	assert.deepEqual(await suggest('  '), []);
	assert.deepEqual(await suggest('zzzzzz'), []);
});

test('tolerates typos in names and comments', async () => {
	const warehouses = await suggest('wharehouse');
	assert.deepEqual(warehouses.slice(0, 2).sort(), [
		'Acme Corp / Warehouse Modernization',
		'Initech / Warehouse Modernization',
	]);
	assert.deepEqual((await suggest('globx'))[1], 'Globex');
	assert.deepEqual(await suggest('procurment'), ['Globex / Customer 360']);
});

test('the name of a customer finds its workloads, including unnamed ones', async () => {
	assert.deepEqual(await suggest('umbrella'), [
		'Umbrella Health / null',
		'Umbrella Health',
	]);
	assert.equal(
		(await suggest('initech warehouse'))[0],
		'Initech / Warehouse Modernization',
	);
});

test('the type that is looked for ranks higher', async () => {
	assert.equal((await suggest('acme')).at(-1), 'Acme Corp');
	assert.equal(
		(await suggest('acme', { types: ['customer', 'workload'] }))[0],
		'Acme Corp',
	);
	assert.deepEqual(await suggest('acme', { types: ['customer'] }), [
		'Acme Corp',
	]);
});

test('names rank above comments, and recent comments above older ones', async () => {
	const [older, newer, named] = await Promise.all([
		t.start_workload('Quokka Older'),
		t.start_workload('Quokka Newer'),
		t.start_workload('Zeppelin Ltd'),
	]);
	const comment = async ({ customer, workload }: typeof older, date: string) =>
		t.log({
			customer: { id: customer },
			workload: { id: workload },
			comment: 'They mentioned a zeppelin.',
			valid_time: { date },
		});
	await comment(newer, '2026-05-02');
	await comment(older, '2026-05-01');
	assert.ok(named);
	assert.deepEqual(await suggest('zeppelin'), [
		'Zeppelin Ltd / null',
		'Zeppelin Ltd',
		'Quokka Newer / null',
		'Quokka Older / null',
	]);
	const suggestions = await t.api.suggest({
		text: 'zeppelin',
		types: workload_first,
	});
	assert.deepEqual(
		suggestions.map(({ matched_comment }) => matched_comment),
		[null, null, 'They mentioned a zeppelin.', 'They mentioned a zeppelin.'],
	);
});

test('finds names that might be duplicates', async () => {
	const customers = (text: string) =>
		suggest(text, {
			types: ['customer'],
			similar_names: { customer_id: null },
		});
	assert.deepEqual(await customers('Acme Corporation'), ['Acme Corp']);
	assert.deepEqual(await customers('Inittech'), ['Initech']);
	assert.deepEqual(await customers('Something Else'), []);

	const initech = await t.api.find_customer('initech');
	assert.deepEqual(
		await suggest('Warehouse Modernisation', {
			types: ['workload'],
			similar_names: { customer_id: initech!.id },
		}),
		['Initech / Warehouse Modernization'],
	);
});

test('finds customers and workloads by label or ID', async () => {
	const acme = await t.api.find_customer('acme-corp');
	assert.ok(acme);
	assert.equal((await t.api.find_customer(acme.id))?.name, 'Acme Corp');
	const workload = await t.api.find_workload(acme.id, 'fraud-detection');
	assert.ok(workload);
	assert.equal(
		(await t.api.find_workload(acme.id, workload.id))?.id,
		workload.id,
	);

	const globex = await t.api.find_customer('globex');
	assert.equal(await t.api.find_workload(globex!.id, workload.id), undefined);
	assert.equal(await t.api.find_customer('nobody'), undefined);
});

test('an unnamed workload can be recognized by its summary', async () => {
	const customer = await t.api.find_customer('umbrella-health');
	const [workload] = await t.api.list_workloads(customer!.id);
	assert.ok(workload);
	assert.equal(workload.name, null);
	assert.deepEqual(workload.owners, ['Priya Shah']);
	assert.ok(workload.started_at instanceof Date);
	assert.match(workload.latest_comment!, /still vague/);
});

test('lists choices in order', async () => {
	const { stages, regions } = await t.api.list_choices();
	assert.deepEqual(
		stages.map(({ id }) => id),
		[1, 2, 3, 4, 5, 6, 90, 91, 99],
	);
	assert.equal(regions.length, 4);
});

test('gets a saved event', async () => {
	const { customer, workload, change } = await t.start_workload('Saved Event');
	const { workload_event_id } = await change({ stage: 1 });
	const event = await t.api.get_event(workload_event_id!);
	assert.equal(event?.customer.id, customer);
	assert.equal(event?.workload?.id, workload);
	assert.equal(event?.author.name, 'Casey');
	assert.equal(await t.api.get_event(customer), undefined);
});
