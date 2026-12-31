import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import pg from 'pg';
import { assert_issues, create_test_api, type TestApi } from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api();
});
after(() => t.database.drop());

test('names sort the way people expect, not by character code', async () => {
	for (const name of ['Zebra', 'apple', 'Émile', 'Eva', 'zoo', 'Acme']) {
		const result = await t.api.create_participant({
			name,
			email: `${encodeURIComponent(name).replaceAll('%', '')}@example.com`,
		});
		assert.ok(result.ok);
	}
	const participants = await t.api.list_participants();
	assert.deepEqual(
		participants.map(({ name }) => name),
		['Acme', 'apple', 'Casey', 'Émile', 'Eva', 'Zebra', 'zoo'],
	);
});

test('names that only look different are duplicates', async () => {
	const start = (name: string, label: string) =>
		t.try_log({ customer: { new: { name, label } }, workload: null });
	// The label differs, so that only the name can be the problem.
	assert.ok((await start('Straße', 'street')).ok);
	assert_issues(await start('STRASSE', 'other-street'), 'customer.name');
	assert.ok((await start('Caf\u00e9', 'coffee')).ok);
	assert_issues(await start('CAFE\u0301', 'other-coffee'), 'customer.name');
	assert.ok((await start('Cafe', 'no-accent')).ok);
});

test('fuzzy search works with accents and other alphabets', async () => {
	await t.log({
		customer: { new: { name: 'Пайплайн', label: 'cyrillic' } },
		workload: null,
	});
	await t.log({
		customer: { new: { name: 'Öresund', label: 'accents' } },
		workload: null,
	});
	const find = async (text: string) => {
		const suggestions = await t.api.suggest({ text, types: ['customer'] });
		return suggestions.map((each) =>
			each.type === 'customer' ? each.customer.label : '',
		);
	};
	assert.deepEqual(await find('пайплаин'), ['cyrillic']);
	assert.deepEqual(await find('öresnd'), ['accents']);
	assert.deepEqual(await find('O\u0308resund'), ['accents']);
});

test('new connections use UTF-8 and UTC, and don’t compile queries', async () => {
	const client = new pg.Client({ connectionString: t.database.url });
	await client.connect();
	try {
		const { rows } = await client.query<{ name: string; value: string }>(
			`select name, setting || ' ' || source as value from pg_settings
				where name in ('server_encoding', 'TimeZone', 'jit') order by lower(name)`,
		);
		assert.deepEqual(
			rows.map(({ value }) => value),
			// Set by the database itself, whatever the server's default is
			['off database', 'UTF8 default', 'UTC database'],
		);
	} finally {
		await client.end();
	}
});
