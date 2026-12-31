import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ClientBase } from 'pg';

interface SchemaChange {
	version: number;
	file_name: string;
	checksum: string;
	sql: string;
}

const file_name_pattern = /^(\d{3})_[a-z0-9_]+\.sql$/;

// An arbitrary number, so that two copies of this script can't run at the same time
const lock_id = 7_473_001;

async function read_changes(directory: string): Promise<SchemaChange[]> {
	const file_names = (await readdir(directory))
		.filter((file_name) => file_name.endsWith('.sql'))
		.sort();
	const changes: SchemaChange[] = [];
	for (const file_name of file_names) {
		const match = file_name_pattern.exec(file_name);
		if (!match) {
			throw new Error(
				`${file_name} must be named like 001_short_description.sql`,
			);
		}
		const version = Number(match[1]);
		if (changes.at(-1)?.version === version) {
			throw new Error(
				`${file_name} has the same number as ${changes.at(-1)?.file_name}`,
			);
		}
		const sql = await readFile(join(directory, file_name), 'utf8');
		const checksum = createHash('sha256').update(sql).digest('hex');
		changes.push({ version, file_name, checksum, sql });
	}
	return changes;
}

/**
 * Applies the files that this database doesn't have yet, in order, each in its own transaction.
 * Returns the names of the files it applied.
 */
export async function apply_changes(
	client: ClientBase,
	directory: string,
): Promise<string[]> {
	const changes = await read_changes(directory);
	await client.query('select pg_advisory_lock($1)', [lock_id]);
	try {
		await client.query(`
			create table if not exists public.schema_change (
				schema_change integer primary key,
				file_name text not null,
				checksum text not null,
				applied_at timestamptz not null default now()
			)
		`);
		const { rows: applied } = await client.query<{
			schema_change: number;
			file_name: string;
			checksum: string;
		}>(
			'select schema_change, file_name, checksum from public.schema_change order by schema_change',
		);

		// Editing a file that was already applied would otherwise silently do nothing.
		for (const { schema_change, file_name, checksum } of applied) {
			const change = changes.find(({ version }) => version === schema_change);
			if (change?.file_name !== file_name || change.checksum !== checksum) {
				throw new Error(
					`${file_name} was changed, renamed, or removed after it was applied. ` +
						'Add a new file instead, or rebuild the development database with "npm run db:rebuild".',
				);
			}
		}

		const latest_version = applied.at(-1)?.schema_change ?? 0;
		const applied_versions = new Set(
			applied.map(({ schema_change }) => schema_change),
		);
		const new_changes = changes.filter(
			({ version }) => !applied_versions.has(version),
		);
		for (const { version, file_name } of new_changes) {
			if (version < latest_version) {
				throw new Error(
					`${file_name} comes before version ${latest_version}, which is already applied. Give it a higher number.`,
				);
			}
		}

		for (const { version, file_name, checksum, sql } of new_changes) {
			await client.query('begin');
			try {
				await client.query(sql);
				await client.query(
					'insert into public.schema_change (schema_change, file_name, checksum) values ($1, $2, $3)',
					[version, file_name, checksum],
				);
				await client.query('commit');
			} catch (error) {
				await client.query('rollback');
				throw new Error(`${file_name} failed, so it was not applied`, {
					cause: error,
				});
			}
		}
		return new_changes.map(({ file_name }) => file_name);
	} finally {
		await client.query('select pg_advisory_unlock($1)', [lock_id]);
	}
}

/** Runs a file of data in one transaction. */
export async function load_data(
	client: ClientBase,
	file: string,
): Promise<void> {
	await client.query('begin');
	try {
		await client.query(await readFile(file, 'utf8'));
		await client.query('commit');
	} catch (error) {
		await client.query('rollback');
		throw new Error(`${file} failed, so none of it was loaded`, {
			cause: error,
		});
	}
}
