import pg from 'pg';

/**
 * PostgreSQL's own collation always sorts the same way. The operating system's can change with an
 * upgrade, which breaks indexes on text. The character type isn't "C", because pg_trgm would then
 * ignore every letter outside of ASCII.
 *
 * These can't change after a database is created. db/changes/005_database_settings.sql checks them.
 */
const options = `
	encoding 'UTF8'
	locale_provider builtin
	builtin_locale 'PG_UNICODE_FAST'
	lc_collate 'C'
	lc_ctype 'C.UTF-8'
	template template0`;

export async function create_database(
	client: pg.Client,
	name: string,
): Promise<void> {
	await client.query(`create database ${pg.escapeIdentifier(name)} ${options}`);
}
