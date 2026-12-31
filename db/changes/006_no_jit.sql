-- The views have many small subqueries, which PostgreSQL expects to be slower than they are. It would
-- then compile them first, which takes about ten times longer than running them. This applies to new
-- connections.
do $$
begin
	execute format('alter database %I set jit to off', current_database());
end
$$;
