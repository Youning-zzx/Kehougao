import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curriculum, courseContext, previewCourse } from '../lib/curriculum.mjs';
import { makeStore as openStore } from '../lib/store.mjs';
import { seedCourses } from './fixtures/legacy-seed.mjs';

const legacyCourses = seedCourses.map(course => ({ ...course, version: 1, published: '2026-12-08' }));
const makeStore = path => openStore(path, legacyCourses);
import { exportAssignment, exportSkill } from '../lib/export.mjs';

test('legacy lessons keep their IDs and version, and preview includes titles only', () => {
  const db = makeStore(':memory:');
  const course = db.current('layout-design');
  const stages = curriculum(course);
  assert.equal(stages.length, 2);
  assert.equal(stages[0].assignments.length, 2);
  const first = courseContext(course);
  const alternate = courseContext(course, stages[0].id, stages[0].assignments[1].id);
  const empty = courseContext(course, stages[1].id);
  assert.equal(first.assignment, course.assignment);
  assert.equal(first.version, course.version);
  assert.notEqual(first.format, alternate.format);
  assert.equal(empty.assignment, '');
  assert.equal(courseContext(course, stages[1].id, stages[0].assignments[0].id), null);
  const preview = JSON.stringify(previewCourse(course));
  assert.match(preview, /校园活动海报版式/);
  assert.ok(!preview.includes(course.requirements));
  const pack = exportSkill(course);
  assert.match(pack.markdown, /## .*视觉层级/);
  assert.ok(pack.markdown.includes(alternate.assignment));
  assert.ok(pack.markdown.includes(stages[1].lesson));
  db.close();
});

test('single assignment export is scoped and follows lesson, assignment, and history sharing rules', () => {
  const db = makeStore(':memory:');
  const course = db.current('layout-design');
  const stages = curriculum(course);
  const stage = stages[0];
  const work = stage.assignments[0];
  stage.lesson = '不允许分享的课时讲解';
  stage.share = false;
  work.requirements = '当前作业的独有要求';
  work.steps = '当前作业的制作步骤';
  work.reference = '参考路径甲';
  work.history = [
    { title: '可分享旧例', text: '可分享参考正文', share: true },
    { title: '私有旧例', text: '私有参考正文', share: false }
  ];
  const markdown = exportAssignment({ ...course, stages }, stage.id, work.id);
  assert.match(markdown, /layout-design|版式/);
  assert.match(markdown, /当前作业的独有要求/);
  assert.match(markdown, /当前作业的制作步骤/);
  assert.match(markdown, /参考路径甲/);
  assert.match(markdown, /可分享参考正文/);
  assert.match(markdown, /请作为《版式设计》的作业创作助手/);
  assert.match(markdown, /一次性输出符合要求/);
  assert.doesNotMatch(markdown, /状态：|待核对|建议向课程管理员确认/);
  assert.doesNotMatch(markdown, /不允许分享的课时讲解|私有参考正文|私有旧例/);
  assert.doesNotMatch(markdown, /活动海报的层级标注/);
  assert.equal(exportAssignment(course, 'missing-stage', work.id), null);
  assert.equal(exportAssignment(course, stage.id, 'missing-assignment'), null);
  assert.equal(exportAssignment(course, stage.id, ''), null);

  const privateWork = { ...work, share: false };
  const privateMarkdown = exportAssignment({ ...course, stages: [{ ...stage, assignments: [privateWork] }] }, stage.id, privateWork.id);
  assert.doesNotMatch(privateMarkdown, /当前作业的独有要求|当前作业的制作步骤|参考路径甲|可分享参考正文/);

  const repeatedReference = { ...work, reference: '可分享参考正文', history: [{ title: '旧例', text: '可分享参考正文', share: true }] };
  const deduplicated = exportAssignment({ ...course, stages: [{ ...stage, assignments: [repeatedReference] }] }, stage.id, repeatedReference.id);
  assert.equal((deduplicated.match(/可分享参考正文/g) || []).length, 1);

  const pendingWork = { ...work, status: 'pending', format: '' };
  const pendingMarkdown = exportAssignment({ ...course, stages: [{ ...stage, period: '课时编号待核对', assignments: [pendingWork] }] }, stage.id, pendingWork.id);
  assert.doesNotMatch(pendingMarkdown, /待核对|建议向课程管理员确认|状态：|交付格式/);
  db.close();
});

test('health query checks SQLite and interrupted queued or running jobs become retryable failures', () => {
  const db = makeStore(':memory:');
  try {
    assert.equal(db.health(), true);
    const job = db.createJob(courseContext(db.current('motion-design')), '测试主题', 'demo', { items: [] }, 'student-a');
    db.claim(job.id);
    db.interrupted();
    assert.equal(db.job(job.id).status, 'failed');
    assert.match(db.job(job.id).error, /服务已重启/);
  } finally { db.close(); }
});

test('public assignment facts exclude instructions, deadlines and unconfirmed formats', async () => {
  const { parseCourseEdit } = await import('../lib/curriculum.mjs');
  const db = makeStore(':memory:');
  const course = db.current('design-basics');
  assert.deepEqual(previewCourse(course).stages[0].assignments[0], {
    id: 'assignment-1', title: '日常物的形态提炼', outcomeType: '形态提炼过程图', format: 'PNG'
  });
  const stages = curriculum(course);
  Object.assign(stages[0].assignments[0], { outcomeType: '公开成果类型', due: '私有截止时间', status: 'pending' });
  const preview = previewCourse({ ...course, stages });
  const work = preview.stages[0].assignments[0];
  assert.equal(work.outcomeType, '公开成果类型');
  assert.equal(work.format, '待核对');
  assert.ok(!JSON.stringify(preview).includes('私有截止时间'));
  assert.equal(parseCourseEdit({ ...course, sample: false }, { ...course, stages, priceCents: 990 })
    .stages[0].assignments[0].outcomeType, '公开成果类型');
  db.close();
});

test('old checkout links redirect to the same free assignment and same-page anchor', async () => {
  const { courseHref, checkoutReturn } = await import('../lib/course-links.mjs');
  const db = makeStore(':memory:');
  const preview = previewCourse(db.current('layout-design'));
  assert.equal(courseHref(preview.id, 'stage-1', 'assignment-2', 'assignment-detail'),
    '/courses/layout-design?stage=stage-1&assignment=assignment-2#assignment-detail');
  assert.equal(checkoutReturn(preview, { stage: 'stage-1', assignment: 'assignment-2', from: 'assignment-detail' }),
    '/courses/layout-design?stage=stage-1&assignment=assignment-2#assignment-detail');
  assert.equal(checkoutReturn(preview, { stage: 'stage-2', assignment: 'assignment-1', from: 'https://outside.invalid' }),
    '/courses/layout-design?stage=stage-2');
  db.close();
});

test('a clean database starts with the published nine courses and stable pilot scope', () => {
  const db = openStore(':memory:');
  try {
    const courses = db.list();
    assert.equal(courses.length, 9);
    assert.equal(courses.reduce((total, course) => total + curriculum(course).length, 0), 27);
    const pilot = db.current('motion-design');
    assert.deepEqual(curriculum(pilot).map(stage => stage.assignments[0].canGenerate), [false, false, true]);
    assert.equal(courseContext(pilot, 'stage-3', 'assignment-1').format, 'docx');
  } finally {
    db.close();
  }
});
