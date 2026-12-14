import { after } from 'next/server';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { assetsFolder, outputFolder, store } from '../../../lib/local.mjs';
import { conceptPlan, localReply, prepareReply, statusLabels } from '../../../lib/course.mjs';
import { courseContext } from '../../../lib/curriculum.mjs';
import { exportAssignment, exportSkill } from '../../../lib/export.mjs';
import { packDocument, performGeneration } from '../../../lib/generation.mjs';
import { cloudReply, providerConfig } from '../../../lib/providers.mjs';
import { createBrowser, requestBrowser } from '../../../lib/browser.mjs';
import { brandName, courseCover } from '../../../lib/presentation.mjs';
import { courseHref } from '../../../lib/course-links.mjs';
import { readJsonBody } from '../../../lib/request-body.mjs';

export const runtime = 'nodejs';

const clean = (value, max = 3000) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const wordType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function json(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

const error = (message, status = 400) => json({ error: message }, status);
const missing = () => error('找不到这个请求。', 404);

function attachment(bytes, type, filename) {
  return new Response(bytes, { headers: {
    'Content-Type': type, 'Cache-Control': 'no-store, no-transform', 'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(filename)
  } });
}

function publicJob(job) {
  const { owner, ...result } = job;
  return { ...result, items: job.items.map(({ task, filename, ...item }) => item) };
}

async function exampleFile(course, key) {
  if (['role', 'scene', 'prop'].includes(key)) {
    return new Response(await readFile(join(assetsFolder, key + '.jpg')), { headers: { 'Content-Type': 'image/jpeg' } });
  }
  if (key === 'word') {
    const theme = '海边信号站';
    const plan = conceptPlan(theme);
    const contents = await packDocument({ ...plan, theme, version: course.version, mode: 'demo',
      items: plan.items.map(item => ({ ...item, filename: item.key + '.jpg' }))
    }, assetsFolder, course);
    return attachment(contents, wordType, '海边信号站-课程成果示例.docx');
  }
  return missing();
}

function queue(db, jobId) {
  after(async () => {
    try {
      await performGeneration(db, jobId, assetsFolder, outputFolder);
    } catch (issue) {
      console.error('Generation runner:', issue.message);
    }
  });
}

function quota(kind, name, fallback) {
  const amount = Number(process.env[name]);
  const limit = Number.isSafeInteger(amount) && amount > 0 && amount <= 1000 ? amount : fallback;
  return { kind, limit, day: new Date(Date.now() + 8 * 60 * 60_000).toISOString().slice(0, 10) };
}

function ownedJob(db, request, id, course) {
  if (!uuid.test(id || '')) return null;
  const owner = requestBrowser(request);
  const job = owner && db.job(id);
  return job && job.owner === owner && job.course === course ? job : null;
}

function localMutation(request) {
  const host = request.headers.get('host') || new URL(request.url).host;
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host)) return false;
  return request.headers.get('origin') === 'http://' + host &&
    /^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || '');
}

export async function GET(request, context) {
  const [resource, id, action, itemKey] = (await context.params).parts;
  const { searchParams, origin } = new URL(request.url);
  const db = store();
  if (resource === 'portfolio' && id === 'courses' && !action) {
    const absolute = path => new URL(path, process.env.COURSE_PUBLIC_ORIGIN || origin).href;
    const courses = db.list().map(course => {
      const cover = courseCover(course.id);
      return { id: course.id, name: course.name, description: course.description, sample: course.sample,
        url: absolute(courseHref(course.id)), cover: cover ? absolute(cover) : null };
    });
    return json({ schemaVersion: 1, name: brandName, courses }, 200, { 'Access-Control-Allow-Origin': '*' });
  }
  if (resource === 'courses' && id) {
    const course = db.current(id);
    if (!course) return error('找不到这门课。', 404);
    if (action === 'version') return json({ version: course.version });
    if (action === 'sample' && id === 'motion-design') return exampleFile(course, itemKey);
    const stage = searchParams.get('stage');
    const assignment = searchParams.get('assignment');
    if (action === 'assignment-file') {
      const file = stage && assignment && db.releaseDownload(course, itemKey || '', stage, assignment);
      return file ? attachment(file.content, 'application/octet-stream', file.name) : error('这份作业文件未发布。', 404);
    }
    if (action === 'assignment-markdown') {
      const markdown = exportAssignment(course, stage, assignment);
      return markdown ? json({ markdown, version: course.version }) : error('请选择有效课时中的作业。', 404);
    }
    if (action === 'skill' || action === 'markdown') {
      const release = db.releaseSkill(course, action);
      if (release) {
        if (action === 'markdown') return json({ markdown: release.content, version: course.version, releaseVersion: release.version });
        return attachment(release.content, 'application/zip', course.id + '-skill-v' + release.version + '.zip');
      }
      const pack = exportSkill(course);
      if (action === 'markdown') return json({ markdown: pack.markdown, version: course.version });
      return attachment(pack.zip, 'application/zip', course.id + '-v' + course.version + '.zip');
    }
    if (action === 'content') {
      const selected = courseContext(course, stage, assignment);
      return selected ? json({ course: selected }) : error('找不到所选课时或作业。', 404);
    }
  }
  if (resource === 'jobs') {
    const job = ownedJob(db, request, id, searchParams.get('course'));
    if (!job) return error('任务不存在。', 404);
    if (!action) return json(publicJob(job));
    if (action === 'document' && job.status === 'ready') {
      const file = await readFile(join(outputFolder, id, 'assignment.docx')).catch(() => null);
      if (!file) return error('找不到文档，请重新生成。', 404);
      const name = job.theme.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').slice(0, 60);
      return attachment(file, wordType, name + '-概念设计.docx');
    }
    if (action === 'image') {
      const item = job.items.find(entry => entry.key === itemKey && entry.status === 'ready');
      if (item) {
        const file = await readFile(join(outputFolder, id, item.filename)).catch(() => null);
        if (file) return new Response(file, { headers: { 'Content-Type': item.filename.endsWith('.png') ? 'image/png' : 'image/jpeg', 'Cache-Control': 'no-store' } });
      }
    }
  }
  return missing();
}

export async function POST(request, context) {
  const [resource, id, action] = (await context.params).parts;
  const retry = resource === 'jobs' && action === 'retry';
  if (!retry && (resource !== 'courses' || action !== 'chat')) return missing();
  if (!localMutation(request)) return error('请从本地课后稿页面发起请求。', 403);
  const input = await readJsonBody(request, 40000);
  if (input.tooLarge) return error('请求内容过长。', 413);
  if (!input.ok) return error('请发送有效的请求。');
  const data = input.data;
  const db = store();
  const config = providerConfig();
  const imageQuota = quota('image', 'COURSE_DAILY_IMAGE_LIMIT', 6);

  if (retry) {
    const job = ownedJob(db, request, id, data.course);
    if (!job) return error('任务不存在。', 404);
    if (job.mode === 'live' && (!config.imageReady || job.model !== config.imageModel)) {
      return error('请恢复这项任务使用的免费生图配置后重试。', 409);
    }
    const state = db.queueRetry(id, job.owner, job.mode === 'live' ? imageQuota : undefined);
    if (state === 'quota') return error('今日的本地生图限额已用完。', 429);
    if (state !== 'queued') return error('当前任务无需重试。', 409);
    queue(db, id);
    return json({ ok: true }, 202);
  }

  const course = id && db.current(id);
  if (!course) return error('找不到这门课。', 404);
  if (data.version !== course.version) return json({ kind: 'outdated', version: course.version, error: '已有新版本，请切换后继续。' }, 409);
  const selected = courseContext(course, clean(data.stage, 50), clean(data.assignment, 50));
  if (!selected) return error('找不到所选课时或作业。', 404);
  const question = clean(data.question, 1200);
  if (!question) return error('请输入你的问题。');
  const history = Array.isArray(data.history) ? data.history.slice(-8)
    .filter(item => ['user', 'assistant'].includes(item?.role) && typeof item.content === 'string')
    .map(({ role, content }) => ({ role, content: clean(content, 1800) })) : [];
  const reply = prepareReply(db, selected, {
    question, action: data.action, waiting: data.waiting === true, previousTheme: clean(data.previousTheme, 120), history
  });
  if (!selected.canGenerate && (data.action === 'generate' || reply.kind === 'guide')) {
    return error('当前作业暂未开放生图，请选择文生图课时。', 403);
  }
  const currentSource = { title: selected.source, label: statusLabels[selected.status] };
  const sources = selected.lessonSource !== selected.source
    ? [currentSource, { title: selected.lessonSource, label: '课时讲解' }] : [currentSource];

  if (reply.kind === 'generate') {
    const demo = data.demo === true;
    if (!config.imageReady && !demo) {
      return json({ kind: 'demo-option', theme: reply.theme, text: '免费生图尚未启用。你可以使用固定示例配图体验 Word 导出。' });
    }
    const present = requestBrowser(request);
    const browser = present ? { id: present } : createBrowser();
    const job = db.createJob(selected, reply.theme, demo ? 'demo' : 'live', conceptPlan(reply.theme, selected.generationNote), browser.id,
      demo ? {} : { quota: imageQuota, model: config.imageModel });
    if (!job) return error('今日的本地生图限额已用完。', 429);
    queue(db, job.id);
    return json({ kind: 'job', job: publicJob(job), text: '已开始准备「' + reply.theme + '」的三张概念图。' },
      202, browser.cookie ? { 'Set-Cookie': browser.cookie } : {});
  }
  if (reply.kind !== 'answer') return json({ ...reply, sources: ['guide', 'review'].includes(reply.kind) ? sources : [] });

  let text = localReply(selected, question);
  let mode = 'local';
  if (config.textReady) {
    mode = 'fallback';
    if (db.reserveModelUsage(quota('chat', 'COURSE_DAILY_CHAT_LIMIT', 30))) {
      try {
        text = await cloudReply(selected, question, history);
        mode = 'live';
      } catch { /* The local answer remains available. */ }
    }
  }
  const historySources = /往届|历年|学长|学姐|去年/.test(question)
    ? selected.history.map(item => ({ title: item.title, label: '历年参考' })) : [];
  return json({ kind: 'answer', text, mode, sources: [...sources, ...historySources] });
}
