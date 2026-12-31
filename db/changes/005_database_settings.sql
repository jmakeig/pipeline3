-- The encoding and collation are chosen when a database is created and can't be changed after that,
-- so all this can do is stop. scripts/create_database.ts has the right settings.
do $$
begin
	if current_setting('server_encoding') <> 'UTF8' then
		raise exception 'The database must use UTF8, but it uses %', current_setting('server_encoding');
	end if;
	if (select datlocprovider from pg_database where datname = current_database()) <> 'b' then
		raise exception 'The database must use the builtin locale provider'
			using hint = 'The collation of the operating system can change with an upgrade.';
	end if;
	if show_trgm('Ж') = '{}' then
		raise exception 'Fuzzy search ignores letters outside of ASCII in this database'
			using hint = 'Create it with lc_ctype ''C.UTF-8''.';
	end if;
	-- This applies to new connections that don't choose another one.
	execute format('alter database %I set timezone to %L', current_database(), 'UTC');
end
$$;
