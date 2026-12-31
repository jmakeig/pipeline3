-- Sample data for development. This writes to the tables directly, not through the app, so it has to
-- keep the names stored on customers and workloads the same as in their events.
-- Dates are relative to when it's loaded, so that the sample data always looks recent.

insert into pipeline.participant (email, label, name) values
	('alex.kim@example.com', 'alex-kim', 'Alex Kim'),
	('priya.shah@example.com', 'priya-shah', 'Priya Shah'),
	('sam.ortiz@example.com', 'sam-ortiz', 'Sam Ortiz'),
	('jo.lind@partner.example', 'jo-lind', 'Jo Lind');

insert into pipeline.cohort (cohort, name) values
	('warehouse-migration', 'Warehouse migration'),
	('spring-campaign', 'Spring campaign');

insert into pipeline.customer (name, label, created_at)
select name, label, now() - days_ago * interval '1 day'
from (values
	('Acme Corp', 'acme-corp', 120),
	('Globex', 'globex', 75),
	('Initech', 'initech', 200),
	('Umbrella Health', 'umbrella-health', 12)
) v (name, label, days_ago);

insert into pipeline.workload (customer, name, label, created_at)
select c.customer, v.name, v.label, now() - v.days_ago * interval '1 day'
from (values
	('acme-corp', 'Warehouse Modernization', 'warehouse-modernization', 120),
	('acme-corp', 'Fraud Detection', 'fraud-detection', 40),
	('globex', 'Customer 360', 'customer-360', 75),
	('initech', 'Reporting Refresh', 'reporting-refresh', 200),
	('initech', 'Warehouse Modernization', 'warehouse-modernization', 90),
	-- The details aren't known yet
	('umbrella-health', null, null, 12)
) v (customer, name, label, days_ago)
join pipeline.customer c on c.label = v.customer;

-- What the app does when it creates a customer or workload: a system event sets the name and owner

insert into pipeline.customer_event
	(customer, author, is_system, valid_time, system_time, time_zone, set_attributes, name, label)
select c.customer, p.participant, true, c.created_at, c.created_at, 'America/Los_Angeles',
	array['name', 'label'], c.name, c.label
from pipeline.customer c
join pipeline.participant p on p.label = case c.label
	when 'acme-corp' then 'alex-kim'
	when 'initech' then 'sam-ortiz'
	else 'priya-shah'
end;

insert into pipeline.workload_event
	(customer, workload, author, is_system, valid_time, system_time, time_zone, set_attributes, name, label)
select w.customer, w.workload, e.author, true, w.created_at, w.created_at, 'America/Los_Angeles',
	case when w.name is null then '{}' else array['name', 'label'] end, w.name, w.label
from pipeline.workload w
join pipeline.customer_event e using (customer);

insert into pipeline.customer_event_owner (customer_event, participant, is_member)
select customer_event, author, true from pipeline.customer_event;

insert into pipeline.workload_event_owner (workload_event, participant, is_member)
select workload_event, author, true from pipeline.workload_event;

-- What the team logged

insert into pipeline.customer_event
	(customer, author, comment, valid_time, system_time, time_zone, set_attributes,
	segment, region, industry, lifetime_value)
select c.customer, p.participant, v.comment,
	now() - v.days_ago * interval '1 day', now() - v.days_ago * interval '1 day', 'America/Los_Angeles',
	array['segment', 'region', 'industry', 'lifetime_value'],
	v.segment, v.region, v.industry, v.lifetime_value
from (values
	('acme-corp', 'alex-kim', 119, 'Account research before the first call.', 'enterprise', 'northam', 'manufacturing', 2500000),
	('globex', 'priya-shah', 74, 'Met at the spring event.', 'corporate', 'emea', 'retail-consumer-goods', 600000),
	('initech', 'sam-ortiz', 199, 'Existing relationship from a previous team.', 'select', 'northam', 'financial-services', 8000000),
	('umbrella-health', 'priya-shah', 12, 'Inbound request from the website.', 'enterprise', 'japac', 'healthcare-life-sciences', null)
) v (customer, author, days_ago, comment, segment, region, industry, lifetime_value)
join pipeline.customer c on c.label = v.customer
join pipeline.participant p on p.label = v.author;

insert into pipeline.customer_event_cohort (customer_event, cohort, is_member)
select e.customer_event, v.cohort, true
from (values
	('acme-corp', 'warehouse-migration'),
	('globex', 'spring-campaign'),
	('initech', 'warehouse-migration')
) v (customer, cohort)
join pipeline.customer c on c.label = v.customer
join pipeline.customer_event e on e.customer = c.customer and not e.is_system;

-- recorded_days_ago is later than days_ago for interactions that were logged late.
insert into pipeline.workload_event
	(customer, workload, author, comment, valid_time, system_time, time_zone, set_attributes,
	stage, size, close_date)
select w.customer, w.workload, p.participant, v.comment,
	now() - v.days_ago * interval '1 day', now() - v.recorded_days_ago * interval '1 day', 'America/Los_Angeles',
	array_remove(array[
		case when v.stage is not null then 'stage' end,
		case when v.size is not null then 'size' end,
		case when v.close_in_days is not null then 'close_date' end
	], null),
	v.stage, v.size, current_date + v.close_in_days
from (values
	('acme-corp', 'warehouse-modernization', 'alex-kim', 118, 118, 'Intro call. They want to move off an aging Oracle warehouse.', 1, 400000, 60),
	('acme-corp', 'warehouse-modernization', 'alex-kim', 109, 109, 'Agreed on scope for the first phase.', 2, null, null),
	('acme-corp', 'warehouse-modernization', 'alex-kim', 104, 104, 'New sponsor, so we are requalifying.', 1, null, null),
	('acme-corp', 'warehouse-modernization', 'alex-kim', 99, 99, 'The new sponsor is on board with the original scope.', 2, null, null),
	('acme-corp', 'warehouse-modernization', 'jo-lind', 60, 55, 'Proof of concept started with their data team.', 3, 450000, null),
	('acme-corp', 'warehouse-modernization', 'alex-kim', 20, 20, 'Proof of concept went well. Waiting on a security review.', null, null, 45),
	('acme-corp', 'fraud-detection', 'sam-ortiz', 38, 38, 'Mentioned in passing by the risk team.', 1, 150000, null),
	('globex', 'customer-360', 'priya-shah', 72, 72, 'Discovery workshop.', 1, 80000, 7),
	('globex', 'customer-360', 'priya-shah', 50, 50, 'Requirements signed off.', 2, null, null),
	('globex', 'customer-360', 'priya-shah', 30, 30, 'Side-by-side evaluation against the incumbent.', 3, null, null),
	('globex', 'customer-360', 'priya-shah', 5, 5, 'Pricing sent to procurement.', 4, 95000, null),
	('initech', 'reporting-refresh', 'sam-ortiz', 195, 195, 'Kickoff with the finance team.', 1, 300000, -60),
	('initech', 'reporting-refresh', 'sam-ortiz', 170, 170, 'Requirements agreed.', 2, null, null),
	('initech', 'reporting-refresh', 'sam-ortiz', 140, 140, 'Evaluation started.', 3, null, null),
	('initech', 'reporting-refresh', 'sam-ortiz', 95, 90, 'Contract review.', 4, null, null),
	('initech', 'reporting-refresh', 'sam-ortiz', 70, 70, 'Signed. Implementation under way.', 5, null, null),
	('initech', 'reporting-refresh', 'sam-ortiz', 15, 15, 'Live in production.', 6, null, null),
	('initech', 'warehouse-modernization', 'sam-ortiz', 88, 88, 'Large migration, early days.', 1, 900000, 60),
	('initech', 'warehouse-modernization', 'sam-ortiz', 45, 45, 'Budget frozen until next quarter.', 90, null, null),
	('umbrella-health', null, 'priya-shah', 10, 10, 'They asked about analytics, but the project is still vague.', null, null, null)
) v (customer, workload, author, days_ago, recorded_days_ago, comment, stage, size, close_in_days)
join pipeline.customer c on c.label = v.customer
join pipeline.workload w on w.customer = c.customer and w.label is not distinct from v.workload
join pipeline.participant p on p.label = v.author;

insert into pipeline.workload_event_competitor (workload_event, competitor, is_member)
select e.workload_event, v.competitor, true
from (values
	('Side-by-side evaluation against the incumbent.', 'snowflake'),
	('Large migration, early days.', 'databricks'),
	('Large migration, early days.', 'oracle')
) v (comment, competitor)
join pipeline.workload_event e on e.comment = v.comment;

insert into pipeline.workload_event_source_environment (workload_event, source_environment, is_member)
select e.workload_event, v.source_environment, true
from (values
	('Intro call. They want to move off an aging Oracle warehouse.', 'oracle-on-premises'),
	('Discovery workshop.', 'mysql-self-managed'),
	('Large migration, early days.', 'teradata')
) v (comment, source_environment)
join pipeline.workload_event e on e.comment = v.comment;

insert into pipeline.workload_event_collaborator (workload_event, participant, is_member)
select e.workload_event, e.author, true
from pipeline.workload_event e
where e.comment in (
	'Proof of concept started with their data team.',
	'Mentioned in passing by the risk team.'
);
