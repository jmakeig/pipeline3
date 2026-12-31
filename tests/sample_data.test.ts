import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { create_test_api, type TestApi } from './test_api.ts';

let t: TestApi;
before(async () => {
	t = await create_test_api({ sample_data: true });
});
after(() => t.database.drop());

test('the stored names are the same as in the events', async () => {
	for (const entity of ['customer', 'workload']) {
		const { rows } = await t.database.pool.query(
			`select count(*)::integer as total,
					count(*) filter (
						where (x.name, x.label) is distinct from (c.name, c.label)
					)::integer as different
				from pipeline.${entity} x join pipeline.${entity}_current c using (${entity})`,
		);
		assert.ok(rows[0].total > 0);
		assert.equal(rows[0].different, 0);
	}
});

test('includes the example from the user spec', async () => {
	const { rows } = await t.database.pool.query(
		`select extract(day from d.duration)::integer as days
			from pipeline.stage_duration_current d
			join pipeline.workload w using (workload)
			join pipeline.customer c using (customer)
			where c.label = 'acme-corp' and w.label = 'warehouse-modernization'
				and d.from_stage = 1 and d.to_stage = 2`,
	);
	assert.deepEqual(rows, [{ days: 19 }]);
});
