create table if not exists auth.session (
	-- A hash of the token in the cookie, so that reading this table isn't enough to sign in
	session bytea primary key,
	participant uuid not null references pipeline.participant,
	created_at timestamptz not null default now(),
	expires_at timestamptz not null
);
