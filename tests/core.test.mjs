import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeStore as openStore } from '../lib/store.mjs';
import { seedCourses } from './fixtures/legacy-seed.mjs';

const legacyCourses = seedCourses.map(course => ({ ...course, version: 1, published: '2026-12-08' }));
const makeStore = path => openStore(path, legacyCourses);
import { prepareReply, localReply, conceptPlan } from '../lib/course.mjs';
import { exportSkill } from '../lib/export.mjs';
import { unzipSync, strFromU8 } from 'fflate';
import { runGeneration } from '../lib/generation.mjs';

test('selecting courses isolates answering, explicit generation and course switches', () => {
  const db = makeStore(':memory:');
  const pilot = db.current('motion-design');
  const layout = db.current('layout-design');
  assert.equal(db.list().length, 9);
  assert.equal(localReply(pilot, '这次作业怎么做').includes('概念图'), true);
  assert.equal(localReply(layout, '这次作业怎么做').includes('海报'), true);
  assert.equal(prepareReply(db, pilot, { question: '字体设计的作业是什么？' }).target, 'type-design');
  assert.equal(prepareReply(db, pilot, { question: '尺寸是多少？' }).kind, 'answer');
  assert.equal(prepareReply(db, pilot, { question: '帮我生成完整作业' }).kind, 'theme');
  assert.deepEqual(prepareReply(db, pilot, { question: '帮我生成完整作业，主题是海边信号站' }), {kind: 'generate', theme: '海边信号站'});
  db.close();
});

test('format conflicts create one visible review task and publishing preserves snapshots', () => {
  const db = makeStore(':memory:');
  const pilot = db.current('motion-design');
  const disputed = db.publish(pilot.id, { ...pilot, status: 'conflict', format: '' }, pilot.version);
  for (let i = 0; i < 2; i += 1) {
    const reply = prepareReply(db, disputed, { question: '帮我生成完整作业，主题是海边信号站' });
    assert.equal(reply.kind, 'review');
  }
  assert.equal(db.reports(pilot.id).filter(report => !report.resolved).length, 1);
  const revised = db.publish(pilot.id, { ...disputed, status: 'demo', format: 'docx' }, disputed.version);
  assert.equal(db.current(pilot.id).version, revised.version);
  assert.equal(db.version(pilot.id, pilot.version).format, 'docx');
  assert.throws(() => db.publish(pilot.id, pilot, pilot.version), /版本/);
  db.close();
});

test('skill uses its own course and excludes restricted materials', () => {
  const db = makeStore(':memory:');
  const pilot = db.current('motion-design');
  const pack = exportSkill({ ...pilot, history: [{ title: '私有示例', text: '只限站内', share: false }] });
  const unpacked = unzipSync(pack.zip);
  assert.match(strFromU8(unpacked['motion-design/SKILL.md']), /name: motion-design/);
  assert.match(pack.markdown, /动态视觉设计/);
  assert.match(pack.markdown, /围绕学生给出的主题或草稿/);
  assert.match(pack.markdown, /历年参考仅作灵感示例/);
  assert.doesNotMatch(pack.markdown, /请找课程管理员获取最新包|建议向课程管理员确认|待管理员核对|状态：/);
  assert.doesNotMatch(pack.markdown, /只限站内|私有示例/);
  db.close();
});

test('generation retries just the failed asset and keeps its published version', async () => {
  const db = makeStore(':memory:');
  const course = db.current('motion-design');
  const job = db.createJob(course, '海边信号站', 'demo', conceptPlan('海边信号站'));
  const calls = [];
  const image = async (_job, item) => {
    calls.push(item.key);
    if (item.key === 'scene' && calls.filter(key => key === 'scene').length === 1) throw Error('临时出错');
    return item.key + '.png';
  };
  await runGeneration(db, job.id, image, async () => {});
  assert.equal(db.job(job.id).status, 'failed');
  assert.equal(db.job(job.id).items.filter(item => item.status === 'ready').length, 2);
  db.publish(course.id, { ...course, assignment: '新版作业' }, course.version);
  await runGeneration(db, job.id, image, async () => {});
  assert.deepEqual(calls, ['role', 'scene', 'prop', 'scene']);
  assert.equal(db.job(job.id).status, 'ready');
  assert.equal(db.job(job.id).version, course.version);
  db.close();
});

test('reads explicit Word format and preserves a prior theme in the same conversation', async () => {
  const { detectFormats } = await import('../lib/format.mjs');
  assert.deepEqual(detectFormats('打包成 Word 文档'), ['docx']);
  assert.deepEqual(detectFormats('导出 PDF 或 PNG'), ['PDF', 'PNG']);
  assert.deepEqual(detectFormats('交一份讲解'), []);
  const db = makeStore(':memory:');
  const pilot = db.current('motion-design');
  assert.deepEqual(prepareReply(db, pilot, {
    question: '帮我生成完整作业', history: [{ role: 'user', content: '我想以海边信号站为主题' }]
  }), { kind: 'generate', theme: '海边信号站' });
  db.close();
});

test('Wan consumes asynchronous choices and submits a one-image request', async t => {
  const { wanImage } = await import('../lib/providers.mjs');
  const bytes = Buffer.from('89504e470d0a1a0a', 'hex');
  const calls = [];
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url, options]);
    if (url.endsWith('/generation')) return Response.json({ output: { task_id: 'abc' } });
    if (url.endsWith('/tasks/abc')) return Response.json({
      output: { task_status: 'SUCCEEDED', choices: [{ message: { content: [{ image: 'https://example.test/image.png' }] } }] },
      usage: { image_count: 1 }
    });
    return new Response(bytes);
  });
  const remembered = [];
  const output = await wanImage({
    imageBase: 'https://example.test/api/v1', imageModel: 'wan2.7-image', key: 'test-key'
  }, { prompt: '海边信号站' }, task => remembered.push(task));
  assert.deepEqual(remembered, ['abc']);
  assert.equal(calls[0][1].headers['X-DashScope-Async'], 'enable');
  assert.equal(JSON.parse(calls[0][1].body).parameters.n, 1);
  assert.equal(calls[2][1].headers, undefined);
  assert.equal(output.usage, 1);
  assert.deepEqual(output.bytes, bytes);
  request.mock.restore();
});

test('a confirmed theme alone does not turn advice or a cancellation into a model call', () => {
  const store = makeStore(':memory:');
  const course = store.current('motion-design');
  const previousTheme = '海边信号站';
  assert.equal(prepareReply(store, course, { question: '怎么生成 Word？', previousTheme }).kind, 'answer');
  assert.equal(prepareReply(store, course, { question: '好的', waiting: true }).kind, 'answer');
  assert.equal(prepareReply(store, course, { question: '先不做了', waiting: true }).kind, 'cancelled');
  const pending = store.publish(course.id, {format: '', status:'pending'}, course.version);
  assert.equal(prepareReply(store, pending, { question: '这次作业怎么做？' }).kind, 'review');
  store.close();
});

test('clears a definitively expired provider task so a retry can submit a replacement', async t => {
  const { wanImage } = await import('../lib/providers.mjs');
  t.mock.method(globalThis, 'fetch', async () => Response.json({ code:'InvalidTaskId' }, { status:404 }));
  const remembered = [];
  await assert.rejects(wanImage({
    imageBase: 'https://example.test/api/v1', imageModel: 'wan2.7-image', key: 'test-key'
  }, { task:'old-task' }, task => remembered.push(task)), /模型服务调用失败/);
  assert.deepEqual(remembered, [null]);
});

test('questions about capabilities, examples and undecided topics do not start generation', () => {
  const db = makeStore(':memory:');
  const course = db.current('motion-design');
  const previousTheme = '海边信号站';
  for (const question of ['能生成 Word 吗？', '为什么生成的 Word 打不开？', '可以给我一份作业参考吗？', '直接给我看往届成品']) {
    assert.equal(prepareReply(db, course, { question, previousTheme }).kind, 'answer', question);
  }
  assert.equal(prepareReply(db, course, { question: '能生成 Word', waiting: true }).kind, 'answer');
  assert.equal(prepareReply(db, course, { question: '直接给我看往届成品', waiting: true }).kind, 'answer');
  assert.equal(prepareReply(db, course, { question: '我还没想好主题', waiting: true }).kind, 'answer');
  assert.equal(prepareReply(db, course, { question: '为什么要做三个视角', waiting: true }).kind, 'answer');
  assert.equal(prepareReply(db, course, { question: '海边信号站', waiting: true }).kind, 'generate');
  assert.equal(prepareReply(db, course, { question: '能帮我生成一份完整作业吗？', previousTheme }).kind, 'generate');
  assert.equal(prepareReply(db, course, { question: '这门课能用摄影基础的景深方法吗？' }).kind, 'answer');
  assert.equal(prepareReply(db, course, { question: '切换到摄影基础' }).target, 'photography');
  db.close();
});
