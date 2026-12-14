import assert from 'node:assert/strict';
import test from 'node:test';
import { makeStore } from '../lib/store.mjs';
import { courseContext } from '../lib/curriculum.mjs';
import { conceptPlan } from '../lib/course.mjs';
import { runGeneration } from '../lib/generation.mjs';
import { providerConfig } from '../lib/providers.mjs';

test('cloud calls require explicit confirmation and a Beijing workspace ID', t => {
  const vars = { DASHSCOPE_WORKSPACE_ID: 'workspace-test', DASHSCOPE_API_KEY: 'test', COURSE_FREE_TIER_CONFIRMED: '0' };
  for (const [key, value] of Object.entries(vars)) {
    const original = process.env[key];
    t.after(() => original === undefined ? delete process.env[key] : process.env[key] = original);
    process.env[key] = value;
  }
  assert.equal(providerConfig().imageReady, false);
  process.env.COURSE_FREE_TIER_CONFIRMED = '1';
  assert.equal(providerConfig().textReady, true);
  assert.equal(providerConfig().imageReady, true);
  assert.equal(providerConfig().imageModel, 'wan2.7-image');
  process.env.DASHSCOPE_WORKSPACE_ID = 'not a valid host';
  assert.equal(providerConfig().imageReady, false);
});

test('a free-quota rejection stops the run and a retry reserves only fresh submissions', async () => {
  const db = makeStore(':memory:');
  try {
    const course = courseContext(db.current('motion-design'), 'stage-3', 'assignment-1');
    const quota = { kind: 'image', day: '2026-12-14', limit: 4 };
    const plan = conceptPlan('海边信号站');
    const job = db.createJob(course, '海边信号站', 'live', plan, 'browser-test', { quota });
    assert.ok(job);
    assert.equal(db.createJob(course, '海边信号站', 'live', plan, 'browser-test', { quota }), null);
    const calls = [];
    await runGeneration(db, job.id, async (_job, item, rememberTask) => {
      calls.push(item.key);
      if (item.key === 'role') return { filename: 'role.png', usage: 1 };
      rememberTask('existing-task');
      throw Object.assign(Error('免费模型额度暂不可用。'), { code: 'AllocationQuota.FreeTierOnly' });
    }, async () => assert.fail('An incomplete job cannot export a document'));
    assert.deepEqual(calls, ['role', 'scene']);
    assert.equal(db.job(job.id).status, 'failed');
    assert.equal(db.queueRetry(job.id, 'another-browser', quota), 'stale');
    assert.equal(db.queueRetry(job.id, 'browser-test', quota), 'queued');
    assert.equal(db.queueRetry(job.id, 'browser-test', quota), 'stale');
    assert.equal(db.reserveModelUsage(quota), false);
  } finally {
    db.close();
  }
});
