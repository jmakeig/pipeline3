-- Reference data. Values are retired, not deleted, so that events can always refer to them.

create table if not exists pipeline.stage (
	stage smallint primary key,
	name text not null unique,
	is_active boolean not null,
	is_retired boolean not null default false
);

create table if not exists pipeline.segment (
	segment text primary key,
	name text not null unique,
	is_retired boolean not null default false
);

create table if not exists pipeline.region (
	region text primary key,
	name text not null unique,
	is_retired boolean not null default false
);

create table if not exists pipeline.industry (
	industry text primary key,
	name text not null unique,
	is_retired boolean not null default false
);

create table if not exists pipeline.cohort (
	cohort text primary key,
	name text not null unique,
	is_retired boolean not null default false
);

create table if not exists pipeline.competitor (
	competitor text primary key,
	name text not null unique,
	is_retired boolean not null default false
);

create table if not exists pipeline.source_environment (
	source_environment text primary key,
	name text not null unique,
	is_retired boolean not null default false
);

-- Entities

create table if not exists pipeline.participant (
	participant uuid primary key default uuidv7(),
	email text not null check (email = lower(email)),
	label text not null check (label ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	name text not null check (btrim(name) <> ''),
	constraint participant_email_unique unique (email),
	constraint participant_label_unique unique (label)
);

-- What makes two names the same: this ignores case, including "ß" and "SS", and the different ways to
-- write a letter such as "é" in Unicode.
create or replace function pipeline.name_key(name text)
returns text
language sql immutable strict parallel safe
return normalize(casefold(normalize(name, NFC)), NFC);

-- The name and label of a customer or workload are copies of the accumulated values from its
-- events. They're stored here only so that the database can enforce that they're unique.

create table if not exists pipeline.customer (
	customer uuid primary key default uuidv7(),
	name text not null check (btrim(name) <> ''),
	label text not null check (label ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	created_at timestamptz not null,
	constraint customer_label_unique unique (label)
);
create unique index if not exists customer_name_unique on pipeline.customer (pipeline.name_key(name));

create table if not exists pipeline.workload (
	workload uuid primary key default uuidv7(),
	customer uuid not null references pipeline.customer,
	-- Empty when the details aren't known yet
	name text check (btrim(name) <> ''),
	label text check (label ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
	created_at timestamptz not null,
	constraint workload_label_unique unique (customer, label),
	-- Lets an event refer to both, so that a workload always belongs to its event's customer
	unique (customer, workload)
);
create unique index if not exists workload_name_unique on pipeline.workload (customer, pipeline.name_key(name));

-- Events. A column that isn't listed in set_attributes wasn't mentioned by the event. One that is
-- listed but null was cleared.

create table if not exists pipeline.customer_event (
	customer_event uuid primary key default uuidv7(),
	customer uuid not null references pipeline.customer,
	author uuid not null references pipeline.participant,
	is_system boolean not null default false,
	comment text,
	valid_time timestamptz not null,
	system_time timestamptz not null,
	time_zone text not null,
	set_attributes text[] not null default '{}',
	name text,
	label text,
	segment text references pipeline.segment,
	region text references pipeline.region,
	industry text references pipeline.industry,
	lifetime_value numeric(14, 2) check (lifetime_value >= 0),
	constraint customer_event_not_in_future check (valid_time <= system_time),
	constraint customer_event_comment_required check (is_system or btrim(coalesce(comment, '')) <> ''),
	check (set_attributes <@ array['name', 'label', 'segment', 'region', 'industry', 'lifetime_value']),
	check (name is null or 'name' = any (set_attributes)),
	check (label is null or 'label' = any (set_attributes)),
	check (segment is null or 'segment' = any (set_attributes)),
	check (region is null or 'region' = any (set_attributes)),
	check (industry is null or 'industry' = any (set_attributes)),
	check (lifetime_value is null or 'lifetime_value' = any (set_attributes)),
	-- A customer always has a name and label.
	check (name is not null or 'name' <> all (set_attributes)),
	check (label is not null or 'label' <> all (set_attributes))
);
create index if not exists customer_event_order
	on pipeline.customer_event (customer, valid_time desc, system_time desc, customer_event desc);

create table if not exists pipeline.workload_event (
	workload_event uuid primary key default uuidv7(),
	customer uuid not null,
	workload uuid not null,
	author uuid not null references pipeline.participant,
	is_system boolean not null default false,
	comment text,
	valid_time timestamptz not null,
	system_time timestamptz not null,
	time_zone text not null,
	set_attributes text[] not null default '{}',
	name text,
	label text,
	stage smallint references pipeline.stage,
	size numeric(14, 2) check (size >= 0),
	close_date date,
	foreign key (customer, workload) references pipeline.workload (customer, workload),
	constraint workload_event_not_in_future check (valid_time <= system_time),
	constraint workload_event_comment_required check (is_system or btrim(coalesce(comment, '')) <> ''),
	check (set_attributes <@ array['name', 'label', 'stage', 'size', 'close_date']),
	check (name is null or 'name' = any (set_attributes)),
	check (label is null or 'label' = any (set_attributes)),
	check (stage is null or 'stage' = any (set_attributes)),
	check (size is null or 'size' = any (set_attributes)),
	check (close_date is null or 'close_date' = any (set_attributes))
);
create index if not exists workload_event_order
	on pipeline.workload_event (workload, valid_time desc, system_time desc, workload_event desc);

-- Changes to sets. Each row adds or removes one member.

create table if not exists pipeline.customer_event_cohort (
	customer_event uuid references pipeline.customer_event,
	cohort text references pipeline.cohort,
	is_member boolean not null,
	primary key (customer_event, cohort)
);

create table if not exists pipeline.customer_event_owner (
	customer_event uuid references pipeline.customer_event,
	participant uuid references pipeline.participant,
	is_member boolean not null,
	primary key (customer_event, participant)
);

create table if not exists pipeline.customer_event_collaborator (
	customer_event uuid references pipeline.customer_event,
	participant uuid references pipeline.participant,
	is_member boolean not null,
	primary key (customer_event, participant)
);

create table if not exists pipeline.workload_event_competitor (
	workload_event uuid references pipeline.workload_event,
	competitor text references pipeline.competitor,
	is_member boolean not null,
	primary key (workload_event, competitor)
);

create table if not exists pipeline.workload_event_source_environment (
	workload_event uuid references pipeline.workload_event,
	source_environment text references pipeline.source_environment,
	is_member boolean not null,
	primary key (workload_event, source_environment)
);

create table if not exists pipeline.workload_event_owner (
	workload_event uuid references pipeline.workload_event,
	participant uuid references pipeline.participant,
	is_member boolean not null,
	primary key (workload_event, participant)
);

create table if not exists pipeline.workload_event_collaborator (
	workload_event uuid references pipeline.workload_event,
	participant uuid references pipeline.participant,
	is_member boolean not null,
	primary key (workload_event, participant)
);
