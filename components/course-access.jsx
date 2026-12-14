'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownToLine, Clipboard } from 'lucide-react';

async function request(url, body) {
  const result = await fetch(url, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  } : { cache: 'no-store' });
  const output = await result.json();
  if (!result.ok) {
    const error = new Error(output.error || '请求未完成。');
    error.status = result.status;
    throw error;
  }
  return output;
}

export function CourseAccess({ id, version, releaseVersion, scope, hasAssignment }) {
  const base = '/api/courses/' + id;
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [markdown, setMarkdown] = useState('');
  const [assignmentMarkdown, setAssignmentMarkdown] = useState('');

  async function copy() {
    setStatus('');
    try {
      const result = await request(base + '/markdown');
      if (result.version !== version) router.refresh();
      try {
        await navigator.clipboard.writeText(result.markdown);
        setStatus('已复制整门课 Skill · v' + (result.releaseVersion ?? result.version));
      } catch {
        setMarkdown(result.markdown);
      }
    } catch (error) {
      setStatus(error.message);
    }
  }

  async function copyAssignment() {
    setStatus('');
    try {
      const query = new URLSearchParams({ stage: scope?.stageId || '', assignment: scope?.assignmentId || '' });
      const result = await request(base + '/assignment-markdown?' + query);
      if (result.version !== version) router.refresh();
      try {
        await navigator.clipboard.writeText(result.markdown);
        setStatus('已复制当前作业要求 · v' + result.version);
      } catch {
        setAssignmentMarkdown(result.markdown);
      }
    } catch (error) {
      setStatus(error.message);
    }
  }

  return <section className="course-access" id="course-access">
    <h2>带走课程 Skill</h2>
      <p>{releaseVersion ? '作者发布 · Skill v' + releaseVersion : '整门课程的课时、作业和可分发资料 · v' + version}</p>
      <button className="button primary full" onClick={copy}><Clipboard size={16} /> 复制课程 Skill</button>
      <button className="button secondary full" onClick={copyAssignment} disabled={!hasAssignment}>
        <Clipboard size={16} /> 复制当前作业要求
      </button>
      {!hasAssignment && <p>当前课时没有选中作业，暂无可复制的作业要求。</p>}
      <a className="button secondary full" href={base + '/skill'}><ArrowDownToLine size={16} /> 下载 Skill ZIP</a>
      {markdown && <textarea className="copy-text" aria-label="课程 Markdown" value={markdown} readOnly onFocus={event => event.currentTarget.select()} />}
      {assignmentMarkdown && <textarea className="copy-text" aria-label="当前作业 Markdown" value={assignmentMarkdown} readOnly onFocus={event => event.currentTarget.select()} />}
    {status && <p className="inline-status" role="status">{status}</p>}
  </section>;
}
