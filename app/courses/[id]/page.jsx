import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, ArrowDownToLine } from 'lucide-react';
import { Header, Footer } from '../../../components/chrome.jsx';
import CourseWorkspace from '../../../components/workspace.jsx';
import { CourseAccess } from '../../../components/course-access.jsx';
import CourseLight from '../../../components/course-light.jsx';
import { store } from '../../../lib/local.mjs';
import { courseContext, previewCourse } from '../../../lib/curriculum.mjs';
import { courseHref, selectCourseScope } from '../../../lib/course-links.mjs';
import { statusLabels } from '../../../lib/course.mjs';
import { providerConfig } from '../../../lib/providers.mjs';
import { courseCover, fileSize } from '../../../lib/presentation.mjs';
import '../../course.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const course = store().current(id);
  return { title: course?.name || '课程' };
}

function SampleOutput({ id }) {
  const base = '/api/courses/' + id + '/sample/';
  return <section className="side-card course-example" id="course-example">
    <h2>成果示例 · 海边信号站</h2>
    <p>角色、场景和道具使用同一组色彩与光影。Word 里可以看每张图的提示词和用途。</p>
    <div className="job-grid">{[['role', '角色概念图'], ['scene', '场景概念图'], ['prop', '道具概念图']].map(([key, label]) =>
      <div className="job-item" key={key}><img src={base + key} alt={label} /><span>{label}</span></div>)}</div>
    <a className="button secondary" href={base + 'word'}><ArrowDownToLine size={16} /> 下载 Word 示例</a>
  </section>;
}

export default async function CoursePage({ params, searchParams }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const db = store();
  const course = db.current(id);
  if (!course) notFound();
  const preview = previewCourse(course);
  const { stage, work } = selectCourseScope(preview, query);
  const scope = { stageId: stage.id, assignmentId: work?.id || '' };
  const selected = courseContext(course, stage.id, work?.id);
  const key = [id, preview.version, stage.id, scope.assignmentId].join(':');
  const config = providerConfig();
  const cover = courseCover(id);
  const release = db.releaseMetadata(course);
  const assignmentFiles = release?.assignments.filter(item =>
    item.access === 'public' && item.stage === stage.id && item.assignment === work?.id) ?? [];
  const sampleWord = id === 'motion-design' && selected.canGenerate;

  return <>
    <Header />
    <main className="site-width course-page" data-course={id}>
      <Link href="/" className="back-link"><ChevronLeft size={16} aria-hidden="true" /> 全部课程</Link>
      <CourseLight>
        <div className="course-masthead-copy">
          <span className="course-kind">{preview.sample ? '示例课程' : '试点课程'}</span>
          <h1>{preview.name}</h1>
          {preview.description && <p>{preview.description}</p>}
        </div>
        {cover && <img className={'course-masthead-image' + (id === 'interaction' ? ' course-masthead-device' : '')} src={cover} alt="" />}
      </CourseLight>
      <div className="course-selection">
        <nav aria-label="课时阶段" className="selection-links">
          {preview.stages.map(item => <Link className="button secondary" aria-current={item.id === stage.id ? 'page' : undefined}
            href={courseHref(id, item.id)} scroll={false} key={item.id}>{item.period} · {item.title}</Link>)}
        </nav>
        {stage.assignments.length > 1 && <nav aria-label="阶段作业" className="selection-links">
          {stage.assignments.map(item => <Link className="button secondary" aria-current={item.id === work.id ? 'page' : undefined}
            href={courseHref(id, stage.id, item.id)} scroll={false} key={item.id}>{item.title}</Link>)}
        </nav>}
      </div>
      <div className="workspace-grid">
        <section className="side-card stage-material" id="lesson-detail" aria-label="课时与作业资料">
          <p className="stage-context">{stage.period} · {stage.title}</p>
          {work && <div id="assignment-detail">
            <h2>{work.title}</h2>
            <h3>作业要求</h3>
            <p className="course-material-text">{selected.requirements}</p>
            {selected.steps && <><h3>从这里开始</h3><p>{selected.steps}</p></>}
            {selected.reference && <><h3>参考路径</h3><p>{selected.reference}</p></>}
            {selected.source && <p className="material-source">出处 · {selected.source}</p>}
          </div>}
          {!work && <h2>{stage.title}</h2>}
          {selected?.lesson && <div className="lesson-notes">
            <h3>课时讲解</h3><p className="course-material-text">{selected.lesson}</p>
          </div>}
          {!work && <p>该课时暂未关联作业。</p>}
        </section>
        <aside className="course-sidebar side-card" aria-label="当前作业与课程资料下载">
          {work && <section className="brief-card">
            <h2>交付信息</h2>
            <dl>
              <div><dt>成果类型</dt><dd>{work.outcomeType}</dd></div>
              <div><dt>交付格式</dt><dd>{work.format}</dd></div>
              {selected.due && <div><dt>截止时间</dt><dd>{selected.due}</dd></div>}
              <div><dt>资料版本</dt><dd>v{preview.version}</dd></div>
            </dl>
            <p className="course-source"><span />{statusLabels[selected.status]}</p>
          </section>}
          <CourseAccess key={key} id={id} version={preview.version} releaseVersion={release?.version}
            scope={scope} hasAssignment={Boolean(work)} />
          {(assignmentFiles.length > 0 || sampleWord) && <section className="assignment-downloads" aria-label="作业示例下载">
            <h2>作业示例</h2>
            {assignmentFiles.map(file => {
              const href = '/api/courses/' + id + '/assignment-file/' + file.id + '?' + new URLSearchParams({ stage: stage.id, assignment: work.id });
              return <a className="button secondary full" key={file.id} href={href}><ArrowDownToLine size={16} />
                <span className="assignment-file-label">{file.name}
                  {Number.isSafeInteger(file.size) && <small>{fileSize(file.size)}</small>}</span>
              </a>;
            })}
            {sampleWord && <a className="button secondary full" href="/api/courses/motion-design/sample/word">
              <ArrowDownToLine size={16} />下载 Word 示例
            </a>}
          </section>}
        </aside>
        <div className="course-content" id="course-questions">
          <CourseWorkspace key={key} course={selected} textEnabled={config.textReady} imageEnabled={config.imageReady} />
        </div>
      </div>
      {id === 'motion-design' && <SampleOutput id={id} />}
    </main>
    <Footer />
  </>;
}
