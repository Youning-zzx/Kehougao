'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowDownToLine, ArrowRight, ArrowUp, BookOpen, Check, FileText,
  Lightbulb, LoaderCircle, Sparkles
} from 'lucide-react';

const prompts = [
  [BookOpen, '复习课堂内容', '这节课讲了什么？'],
  [FileText, '看作业要求', '这次作业怎么做？'],
  [Lightbulb, '找设计参考', '可以去哪找这次作业的设计参考？']
];

function QuestionHeader({ description }) {
  return <div className="chat-header">
    <div className="chat-symbol"><Sparkles size={20} aria-hidden="true" /></div>
    <div><h2>课程答疑</h2><p>{description}</p></div>
  </div>;
}

async function request(url, body) {
  const response = await fetch(url, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : { cache: 'no-store' });
  return { ...await response.json(), ok: response.ok };
}

function PlainAnswer({ value }) {
  return value.split(/\n\n+/).filter(Boolean).map((paragraph, index) =>
    <p key={index}>{paragraph.replace(/\*\*|^#{1,4}\s+/gm, '')}</p>);
}

function JobPanel({ job, retry, pending }) {
  const link = '/api/jobs/' + job.id;
  const query = '?course=' + job.course;
  return <section className="job-panel" aria-label="Word 生成进度" data-testid="generation-job">
    <div className="job-heading">
      <div><h3>{job.theme}</h3><p>{job.mode === 'demo' ? '演示配图 · 固定素材' : 'AI 生成概念图'} · v{job.version}</p></div>
      {['running', 'queued'].includes(job.status) && <LoaderCircle size={19} className="spin" aria-label="生成中" />}
      {job.status === 'ready' && <Check size={20} className="success-icon" aria-label="已完成" />}
    </div>
    <div className="job-grid">
      {job.items.map(item => <div className="job-item" key={item.key}>
        {item.status === 'ready' ? <img src={link + '/image/' + item.key + query} alt={item.title} /> :
          <div className="job-placeholder">{item.status === 'failed' ? '待重试' : item.status === 'running' ? '生成中' : '等待'}</div>}
        <span>{item.title}</span>
      </div>)}
    </div>
    {job.status === 'failed' && <p className="notice" role="status">{job.error}</p>}
    {job.status === 'ready' && <div className="job-actions">
      <a className="button primary" href={link + '/document' + query}><ArrowDownToLine size={16} /> 下载 Word</a>
      <span>{(job.elapsed / 1000).toFixed(1)} 秒 · {job.mode === 'demo' ? '未调用模型' : '已生成 ' + job.usage + ' 张 · ' + job.model}</span>
    </div>}
    {job.status === 'failed' && <button className="button secondary" onClick={retry} disabled={pending || job.retrying}>重试未完成部分</button>}
  </section>;
}

export default function CourseWorkspace({ course, textEnabled, imageEnabled }) {
  const router = useRouter();
  const base = '/api/courses/' + course.id;
  const storageKey = ['free-course-thread', course.id, course.version, course.stageId, course.assignmentId].join(':');
  const [thread, setThread] = useState({ messages: [], waiting: false, theme: '', job: null, demoOffer: '' });
  const [restored, setRestored] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [outdated, setOutdated] = useState(false);
  const end = useRef(null);
  const composer = useRef(null);
  const working = useRef(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) setThread(JSON.parse(saved));
    } catch {
      // A fresh conversation remains available if storage is blocked.
    }
    setRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (restored) {
      try { sessionStorage.setItem(storageKey, JSON.stringify(thread)); } catch { /* Storage is optional. */ }
    }
  }, [thread, restored, storageKey]);

  useEffect(() => {
    if (thread.messages.length) end.current?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [thread.messages.length]);

  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const latest = await request(base + '/version');
        if (latest.ok && latest.version !== course.version) setOutdated(true);
      } catch { /* The next request can check the version again. */ }
    }, 6000);
    return () => clearInterval(timer);
  }, [base, course.version]);

  const id = thread.job?.id;
  const jobStatus = thread.job?.status;
  const retrying = thread.job?.retrying;
  useEffect(() => {
    if (!id || !(['running', 'queued'].includes(jobStatus) || retrying)) return;
    let active = true;
    let timer;
    async function poll() {
      try {
        const job = await request('/api/jobs/' + id + '?course=' + course.id);
        if (!active) return;
        if (job.ok) setThread(previous => ({ ...previous, job: {
          ...job, retrying: previous.job?.retrying && job.status === 'failed' && Date.now() - previous.job.retrying < 10000
            ? previous.job.retrying : false
        } }));
        else if (job.ok === false && job.error) {
          setNotice(job.error);
          setThread(previous => ({ ...previous, job: null }));
          return;
        }
      } catch { /* The next poll can reconnect. */ }
      if (active) timer = setTimeout(poll, 950);
    }
    timer = setTimeout(poll, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [id, jobStatus, retrying, course.id]);

  async function send(text, action, demo = false) {
    const question = text.trim();
    if (!question || working.current || outdated) return;
    working.current = true;
    setBusy(true);
    setNotice('');
    setInput('');
    setThread(previous => ({ ...previous, messages: [...previous.messages, { role: 'user', text: question }] }));
    try {
      const result = await request(base + '/chat', {
        question, action, demo, version: course.version, stage: course.stageId, assignment: course.assignmentId, waiting: thread.waiting,
        previousTheme: thread.demoOffer || thread.theme,
        history: thread.messages.map(({ role, text }) => ({ role, content: text }))
      });
      if (!result.ok) {
        if (result.kind === 'outdated') setOutdated(true);
        throw Error(result.error);
      }
      setThread(previous => ({
        ...previous,
        waiting: result.kind === 'theme' || (previous.waiting && result.kind === 'answer'),
        theme: result.job?.theme || result.theme || previous.theme,
        demoOffer: result.kind === 'demo-option' ? result.theme : '',
        job: result.job || previous.job,
        messages: [...previous.messages, {
          role: 'assistant', text: result.text || ('这条问题对应《' + result.name + '》。'),
          kind: result.kind, target: result.target, name: result.name, sources: result.sources, mode: result.mode
        }]
      }));
    } catch (issue) {
      setNotice(issue.message || '发送失败，请重试。');
      setInput(question);
      setThread(previous => ({ ...previous, messages: previous.messages.slice(0, -1) }));
    } finally {
      working.current = false;
      setBusy(false);
      composer.current?.focus();
    }
  }

  async function retry() {
    setNotice('');
    setThread(previous => ({ ...previous, job: { ...previous.job, retrying: Date.now() } }));
    try {
      const result = await request('/api/jobs/' + id + '/retry', { course: course.id });
      if (!result.ok) throw Error(result.error);
    } catch (issue) {
      setNotice(issue.message || '重试失败。');
      setThread(previous => ({ ...previous, job: { ...previous.job, retrying: false } }));
    }
  }

  const generating = ['queued', 'running'].includes(jobStatus) || Boolean(retrying);
  return <>
    {outdated && <div className="notice version-notice" role="status">
      本课程已发布新版本。<button className="text-button" onClick={() => router.refresh()}>切换到最新版 <ArrowRight size={16} /></button>
    </div>}
      <section className="chat-panel" aria-label="课程答疑">
        <QuestionHeader description={textEnabled ? '基于本课程资料回答' : '本地资料问答'} />
        <div className="chat-content" aria-live="polite">
          {thread.messages.length === 0 && <div className="welcome">
            <div className="welcome-icon"><BookOpen size={24} strokeWidth={1.6} aria-hidden="true" /></div>
            <h3>你想先了解什么？</h3>
            <p>{course.assignment ? '可以问这节课的知识点、作业要求，或怎么开始做。' : '可以问当前课时的知识点。'}</p>
            <div className="prompt-grid">{(course.assignment ? prompts : prompts.slice(0, 1)).map(([Icon, title, question]) =>
              <button className="prompt" key={title} onClick={() => send(question)} disabled={busy || outdated}>
                <Icon size={18} strokeWidth={1.7} aria-hidden="true" />{title}
              </button>)}</div>
          </div>}
          {thread.messages.map((message, index) => <div className={'message ' + message.role} key={index}>
            {message.role === 'assistant' && <span className="answer-icon"><Sparkles size={15} aria-hidden="true" /></span>}
            <div className="message-bubble">
              <PlainAnswer value={message.text} />
              {message.mode === 'fallback' && <div className="message-meta">文本 API 暂不可用 · 本地资料回答</div>}
              {message.sources?.length > 0 && <div className="message-sources">{message.sources.map(source =>
                <span key={source.title + source.label}><FileText size={13} aria-hidden="true" />{source.label} · {source.title}</span>
              )}</div>}
              {message.kind === 'switch' && <Link className="text-button inline-link" href={'/courses/' + message.target}>去{message.name}<ArrowRight size={15} /></Link>}
            </div>
          </div>)}
          {busy && <div className="thinking"><LoaderCircle className="spin" size={16} /> 正在查看课程资料</div>}
          {thread.demoOffer && <button className="button secondary demo-offer" onClick={() => send('导出演示 Word', 'generate', true)} disabled={busy || outdated || generating}>使用示例配图导出 Word <ArrowRight size={16} /></button>}
          {thread.job && <JobPanel job={thread.job} retry={retry} pending={busy} />}
          <div ref={end} />
        </div>
        <div className="composer-area">
          {notice && <p className="notice" role="alert">{notice}</p>}
          <form className="composer" onSubmit={event => { event.preventDefault(); send(input); }}>
            <label className="sr-only" htmlFor="question">输入课程问题</label>
            <input ref={composer} autoComplete="off" id="question" maxLength={1200} value={input}
              onChange={event => setInput(event.target.value)} placeholder={thread.waiting ? '写一句你的影片主题…' : '问问这门课…'} />
            <button className="send-button" aria-label="发送问题" disabled={busy || outdated || !input.trim()}><ArrowUp size={21} aria-hidden="true" /></button>
          </form>
          <div className="composer-actions">
            {course.canGenerate && <button className="text-button" onClick={() => send('请帮我生成完整作业', 'generate')} disabled={busy || outdated || generating}>
              <Sparkles size={15} /> 生成概念图与 Word
            </button>}
            {course.canGenerate && !imageEnabled && <span>可使用示例配图导出 Word</span>}
          </div>
        </div>
      </section>
  </>;
}
