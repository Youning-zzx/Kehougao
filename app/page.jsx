import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { CourseCarousel, DiscoveryHero } from '../components/course-discovery.jsx';
import { BrandMark } from '../components/chrome.jsx';
import { store } from '../lib/local.mjs';
import { previewCourse } from '../lib/curriculum.mjs';
import { brandName, courseCover } from '../lib/presentation.mjs';
import './home.css';

export const dynamic = 'force-dynamic';

const logoRows = [
  [['figma', 'Figma'], ['photoshop', 'Photoshop'], ['illustrator', 'Illustrator'], ['after-effects', 'After Effects'],
    ['blender', 'Blender'], ['3ds-max', '3ds Max'], ['rhino', 'Rhino'], ['sketchup', 'SketchUp']],
  [['chatgpt', 'ChatGPT'], ['gemini', 'Gemini'], ['midjourney', 'Midjourney'], ['comfyui', 'ComfyUI'],
    ['cursor', 'Cursor'], ['antigravity', 'Antigravity'], ['workbuddy', 'WorkBuddy'], ['qgis', 'QGIS']],
];

function LogoRows() {
  return <section className="discovery-references" id="references" aria-labelledby="reference-title">
    <h2 id="reference-title">设计与创作工具</h2>
    {logoRows.map((row, index) => <div className="discovery-logo-row" key={index}>
      <div className="discovery-logo-track">
        {[false, true].map(clone => <div className="discovery-logo-group" key={String(clone)} aria-hidden={clone || undefined}>
          {row.map(([id, name]) => <span key={id}><img src={'/discovery/tools/' + id + '.svg'} alt={name} loading="lazy" /></span>)}
        </div>)}
      </div>
    </div>)}
  </section>;
}

export default function Home() {
  const courses = store().list().map(course => {
    const preview = previewCourse(course);
    return {
      ...preview,
      icon: course.icon,
      color: course.color,
      cover: courseCover(course.id),
    };
  });
  const pilot = courses.find(course => course.id === 'motion-design');
  const sample = '/courses/motion-design#course-example';

  return <div className="discovery-page" id="discovery-top">
    <header className="discovery-header">
      <nav aria-label="首页导航">
        <a href="#discovery-top" className="discovery-mark" aria-label="返回首页"><BrandMark /></a>
        <a href="#courses">探索课程</a>
        <a href="#references">创作工具</a>
      </nav>
      <a href="#discovery-top" className="discovery-wordmark">{brandName}</a>
      <div className="discovery-header-actions">
        <a className="discovery-pill" href="#course-search">搜索课程</a>
      </div>
    </header>
    <main>
      <DiscoveryHero courses={courses} />
      <CourseCarousel courses={courses} />
      <LogoRows />
    </main>
    <footer className="discovery-footer" id="discover">
      <div className="discovery-footer-lead">
        <h2>从这次作业<br />开始</h2>
        <div className="discovery-footer-actions">
          <a className="discovery-pill" href="#courses">浏览课程</a>
          <a className="discovery-pill discovery-pill-muted" href="#course-search">搜索课程</a>
        </div>
      </div>
      <nav aria-label="探索">
        <h3>探索</h3>
        <a href="#courses">全部课程</a>
        <a href="#references">创作工具</a>
        {pilot && <Link href={sample}>成果示例</Link>}
      </nav>
      <nav aria-label={brandName}>
        <h3>{brandName}</h3>
        <a href="#discovery-top">返回顶部</a>
      </nav>
      {pilot && <Link className="discovery-footer-card" href={sample}>
        <span>{pilot.name}<ArrowUpRight size={16} aria-hidden="true" /></span>
        <img src="/api/courses/motion-design/sample/scene" alt="海边信号站的场景概念图" loading="lazy" />
      </Link>}
    </footer>
  </div>;
}
