-- Loaded by "npm run db:apply", every time. Adds new values and updates names. To stop using a value,
-- set is_retired in the database rather than removing it from here.

insert into pipeline.stage (stage, name, is_active) values
	(1, 'Qualify', true),
	(2, 'Refine', true),
	(3, 'Evaluate', true),
	(4, 'Negotiate', true),
	(5, 'Implement', true),
	(6, 'Go live', true),
	(90, 'Stalled', false),
	(91, 'Disqualified', false),
	(99, 'Lost', false)
on conflict (stage) do update set name = excluded.name, is_active = excluded.is_active;

insert into pipeline.segment (segment, name) values
	('select', 'Select'),
	('enterprise', 'Enterprise'),
	('corporate', 'Corporate'),
	('smb', 'SMB'),
	('public-sector', 'Public Sector')
on conflict (segment) do update set name = excluded.name;

insert into pipeline.region (region, name) values
	('northam', 'NORTHAM'),
	('latam', 'LATAM'),
	('emea', 'EMEA'),
	('japac', 'JAPAC')
on conflict (region) do update set name = excluded.name;

insert into pipeline.industry (industry, name) values
	('financial-services', 'Financial Services'),
	('healthcare-life-sciences', 'Healthcare and Life Sciences'),
	('retail-consumer-goods', 'Retail and Consumer Goods'),
	('manufacturing', 'Manufacturing'),
	('technology', 'Technology'),
	('media-telecommunications', 'Media and Telecommunications'),
	('energy-utilities', 'Energy and Utilities'),
	('transportation-logistics', 'Transportation and Logistics'),
	('government', 'Government'),
	('education', 'Education'),
	('professional-services', 'Professional Services'),
	('other', 'Other')
on conflict (industry) do update set name = excluded.name;

insert into pipeline.source_environment (source_environment, name) values
	('oracle-on-premises', 'Oracle, on-premises'),
	('sql-server-on-premises', 'SQL Server, on-premises'),
	('mysql-self-managed', 'MySQL, self-managed'),
	('postgresql-self-managed', 'PostgreSQL, self-managed'),
	('teradata', 'Teradata'),
	('hadoop', 'Hadoop'),
	('amazon-rds', 'Amazon RDS'),
	('amazon-redshift', 'Amazon Redshift'),
	('azure-sql', 'Azure SQL'),
	('google-bigquery', 'Google BigQuery'),
	('snowflake', 'Snowflake')
on conflict (source_environment) do update set name = excluded.name;

insert into pipeline.competitor (competitor, name) values
	('snowflake', 'Snowflake'),
	('databricks', 'Databricks'),
	('amazon-web-services', 'Amazon Web Services'),
	('microsoft', 'Microsoft'),
	('google-cloud', 'Google Cloud'),
	('oracle', 'Oracle')
on conflict (competitor) do update set name = excluded.name;
