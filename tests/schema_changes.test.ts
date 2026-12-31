import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import type { PoolClient } from 'pg';
import { apply_changes } from '../scripts/schema_changes.ts';
import { create_test_database, type TestDatabase } from './test_database.ts';

let database: TestDatabase;
let client: PoolClient;
let directory: string;

before(async () => {
	database = await create_test_database();
});
after(() => database.drop());

beforeEach(async () => {
	client = await database.pool.connect();
	await client.query('drop table if exists public.schema_change, a, b');
	directory = await mkdtemp(join(tmpdir(), 'schema_changes_'));
	await writeFile(join(directory, '001_a.sql'), 'create table a (a integer);');
});
afterEach(async () => {
	client.release();
	await rm(directory, { recursive: true });
});

test('applies only the files that are new', async () => {
	assert.deepEqual(await apply_changes(client, directory), ['001_a.sql']);
	assert.deepEqual(await apply_changes(client, directory), []);

	await writeFile(join(directory, '002_b.sql'), 'create table b (b integer);');
	assert.deepEqual(await apply_changes(client, directory), ['002_b.sql']);
});

test('leaves nothing behind when a file fails', async () => {
	await writeFile(
		join(directory, '002_b.sql'),
		'create table b (b integer); select no_such_column;',
	);
	await assert.rejects(apply_changes(client, directory), /002_b\.sql failed/);

	const { rows } = await client.query(
		`select to_regclass('a') is not null as has_a, to_regclass('b') is not null as has_b,
			(select max(schema_change) from public.schema_change) as version`,
	);
	assert.deepEqual(rows, [{ has_a: true, has_b: false, version: 1 }]);
});

test('rejects a file that was edited after it was applied', async () => {
	await apply_changes(client, directory);
	await writeFile(join(directory, '001_a.sql'), 'create table a (b integer);');
	await assert.rejects(
		apply_changes(client, directory),
		/001_a\.sql was changed/,
	);
});

test('rejects a new file with a lower number than one already applied', async () => {
	await rm(join(directory, '001_a.sql'));
	await writeFile(join(directory, '002_b.sql'), 'create table b (b integer);');
	await apply_changes(client, directory);
	await writeFile(join(directory, '001_a.sql'), 'create table a (a integer);');
	await assert.rejects(
		apply_changes(client, directory),
		/Give it a higher number/,
	);
});

test('rejects two files with the same number', async () => {
	await writeFile(join(directory, '001_b.sql'), 'create table b (b integer);');
	await assert.rejects(apply_changes(client, directory), /same number/);
});
