-- These hide the bitemporal model: they show each customer and workload as one row with one value per
-- attribute, and the stages a workload has been through.
--
-- The functions take a snapshot and use only what was recorded by then. An attribute's value comes
-- from the event with the latest valid time. If there's a tie, the one recorded last applies. IDs
-- increase over time, so they settle ties between events recorded in the same transaction. A valid
-- time is never later than its system time, so there's no need to compare it to the snapshot.
--
-- The views are the same thing as of now.

create or replace function pipeline.customer_at(snapshot timestamptz)
returns table (
	customer uuid,
	name text,
	label text,
	segment text,
	region text,
	industry text,
	lifetime_value numeric,
	cohorts text[],
	owners uuid[],
	collaborators uuid[],
	created_at timestamptz
)
language sql stable
as $$
	select
		x.customer,
		(
			select e.name from pipeline.customer_event e
			where e.customer = x.customer and 'name' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.customer_event desc
			limit 1
		),
		(
			select e.label from pipeline.customer_event e
			where e.customer = x.customer and 'label' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.customer_event desc
			limit 1
		),
		(
			select e.segment from pipeline.customer_event e
			where e.customer = x.customer and 'segment' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.customer_event desc
			limit 1
		),
		(
			select e.region from pipeline.customer_event e
			where e.customer = x.customer and 'region' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.customer_event desc
			limit 1
		),
		(
			select e.industry from pipeline.customer_event e
			where e.customer = x.customer and 'industry' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.customer_event desc
			limit 1
		),
		(
			select e.lifetime_value from pipeline.customer_event e
			where e.customer = x.customer and 'lifetime_value' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.customer_event desc
			limit 1
		),
		array(
			select m.cohort from (
				select distinct on (s.cohort) s.cohort, s.is_member
				from pipeline.customer_event_cohort s
				join pipeline.customer_event e using (customer_event)
				where e.customer = x.customer and e.system_time <= snapshot
				order by s.cohort, e.valid_time desc, e.system_time desc, e.customer_event desc
			) m
			where m.is_member
			order by m.cohort
		),
		array(
			select m.participant from (
				select distinct on (s.participant) s.participant, s.is_member
				from pipeline.customer_event_owner s
				join pipeline.customer_event e using (customer_event)
				where e.customer = x.customer and e.system_time <= snapshot
				order by s.participant, e.valid_time desc, e.system_time desc, e.customer_event desc
			) m
			where m.is_member
			order by m.participant
		),
		array(
			select m.participant from (
				select distinct on (s.participant) s.participant, s.is_member
				from pipeline.customer_event_collaborator s
				join pipeline.customer_event e using (customer_event)
				where e.customer = x.customer and e.system_time <= snapshot
				order by s.participant, e.valid_time desc, e.system_time desc, e.customer_event desc
			) m
			where m.is_member
			order by m.participant
		),
		x.created_at
	from pipeline.customer x
	where x.created_at <= snapshot
$$;

create or replace view pipeline.customer_current as
	select * from pipeline.customer_at('infinity');

create or replace function pipeline.workload_at(snapshot timestamptz)
returns table (
	workload uuid,
	customer uuid,
	name text,
	label text,
	stage smallint,
	size numeric,
	close_date date,
	competitors text[],
	source_environments text[],
	owners uuid[],
	collaborators uuid[],
	created_at timestamptz
)
language sql stable
as $$
	select
		x.workload,
		x.customer,
		(
			select e.name from pipeline.workload_event e
			where e.workload = x.workload and 'name' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.workload_event desc
			limit 1
		),
		(
			select e.label from pipeline.workload_event e
			where e.workload = x.workload and 'label' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.workload_event desc
			limit 1
		),
		(
			select e.stage from pipeline.workload_event e
			where e.workload = x.workload and 'stage' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.workload_event desc
			limit 1
		),
		(
			select e.size from pipeline.workload_event e
			where e.workload = x.workload and 'size' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.workload_event desc
			limit 1
		),
		(
			select e.close_date from pipeline.workload_event e
			where e.workload = x.workload and 'close_date' = any (e.set_attributes) and e.system_time <= snapshot
			order by e.valid_time desc, e.system_time desc, e.workload_event desc
			limit 1
		),
		array(
			select m.competitor from (
				select distinct on (s.competitor) s.competitor, s.is_member
				from pipeline.workload_event_competitor s
				join pipeline.workload_event e using (workload_event)
				where e.workload = x.workload and e.system_time <= snapshot
				order by s.competitor, e.valid_time desc, e.system_time desc, e.workload_event desc
			) m
			where m.is_member
			order by m.competitor
		),
		array(
			select m.source_environment from (
				select distinct on (s.source_environment) s.source_environment, s.is_member
				from pipeline.workload_event_source_environment s
				join pipeline.workload_event e using (workload_event)
				where e.workload = x.workload and e.system_time <= snapshot
				order by s.source_environment, e.valid_time desc, e.system_time desc, e.workload_event desc
			) m
			where m.is_member
			order by m.source_environment
		),
		array(
			select m.participant from (
				select distinct on (s.participant) s.participant, s.is_member
				from pipeline.workload_event_owner s
				join pipeline.workload_event e using (workload_event)
				where e.workload = x.workload and e.system_time <= snapshot
				order by s.participant, e.valid_time desc, e.system_time desc, e.workload_event desc
			) m
			where m.is_member
			order by m.participant
		),
		array(
			select m.participant from (
				select distinct on (s.participant) s.participant, s.is_member
				from pipeline.workload_event_collaborator s
				join pipeline.workload_event e using (workload_event)
				where e.workload = x.workload and e.system_time <= snapshot
				order by s.participant, e.valid_time desc, e.system_time desc, e.workload_event desc
			) m
			where m.is_member
			order by m.participant
		),
		x.created_at
	from pipeline.workload x
	where x.created_at <= snapshot
$$;

create or replace view pipeline.workload_current as
	select * from pipeline.workload_at('infinity');

-- Every time a workload's accumulated stage changed, in order of valid time. An event that repeats
-- the current stage, or that was replaced by a later one with the same valid time, isn't included.
create or replace function pipeline.stage_occurrence_at(snapshot timestamptz)
returns table (
	workload uuid,
	stage smallint,
	entered_at timestamptz,
	-- Empty for the current stage
	left_at timestamptz
)
language sql stable
as $$
	with effective as (
		select distinct on (e.workload, e.valid_time) e.workload, e.valid_time, e.stage
		from pipeline.workload_event e
		where 'stage' = any (e.set_attributes) and e.system_time <= snapshot
		order by e.workload, e.valid_time, e.system_time desc, e.workload_event desc
	),
	compared as (
		select f.*, lag(f.stage) over (partition by f.workload order by f.valid_time) as previous_stage
		from effective f
	),
	changed as (
		select
			c.workload,
			c.stage,
			c.valid_time as entered_at,
			lead(c.valid_time) over (partition by c.workload order by c.valid_time) as left_at
		from compared c
		where c.stage is distinct from c.previous_stage
	)
	-- A cleared stage ends the one before it, but isn't a stage itself.
	select * from changed where stage is not null
$$;

create or replace view pipeline.stage_occurrence_current as
	select * from pipeline.stage_occurrence_at('infinity');

-- How long each workload took between neighboring active stages, and for the full cycle: the last
-- occurrence of the higher stage minus the first occurrence of the lower one, but never below zero.
-- There's no row if the workload never entered one of the two.
create or replace function pipeline.stage_duration_at(snapshot timestamptz)
returns table (
	workload uuid,
	from_stage smallint,
	to_stage smallint,
	duration interval,
	completed_at timestamptz
)
language sql stable
as $$
	with active as (
		select s.stage, lead(s.stage) over (order by s.stage) as next_stage
		from pipeline.stage s
		where s.is_active
	),
	pair as (
		select a.stage as from_stage, a.next_stage as to_stage from active a where a.next_stage is not null
		union
		select min(a.stage), max(a.stage) from active a
	),
	bounds as (
		select o.workload, o.stage, min(o.entered_at) as first_entered_at, max(o.entered_at) as last_entered_at
		from pipeline.stage_occurrence_at(snapshot) o
		group by o.workload, o.stage
	)
	select
		lower_stage.workload,
		p.from_stage,
		p.to_stage,
		greatest(higher_stage.last_entered_at - lower_stage.first_entered_at, interval '0'),
		higher_stage.last_entered_at
	from pair p
	join bounds lower_stage on lower_stage.stage = p.from_stage
	join bounds higher_stage on higher_stage.stage = p.to_stage and higher_stage.workload = lower_stage.workload
$$;

create or replace view pipeline.stage_duration_current as
	select * from pipeline.stage_duration_at('infinity');
