'use client';

import Link from 'next/link';
import { ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CourseIcon } from './chrome.jsx';
import { courseCover, courseCoverIds } from '../lib/presentation.mjs';

const headlines = [
  ['看懂这节课', '开始做作业', 'layout-design', 'type-design'],
  ['找设计参考', '做第一版草稿', 'photography', 'color-theory'],
  ['理清交付要求', '完成这次作业', 'motion-design', 'design-basics'],
];

const floatingTiles = [
  [13, 10, 93, 32], [33, 9, 67, -22], [46, 3, 46, 6], [58, 8, 56, 26],
  [70, 20, 76, -30], [84, 12, 92, -25], [96, 7, 52, 14], [7, 27, 59, 17],
  [22, 24, 55, 37], [91, 35, 77, -12], [101, 28, 75, -11], [5, 52, 82, 4],
  [18, 44, 67, 9], [75, 40, 60, -12], [88, 58, 58, 10], [20, 69, 75, -17],
  [8, 76, 83, -15], [26, 87, 54, -30], [40, 83, 45, 30], [53, 88, 56, -7],
  [67, 81, 62, -35], [84, 80, 85, 31], [99, 73, 71, 23], [12, 99, 70, -34],
  [37, 101, 64, 25], [73, 96, 78, -35], [92, 99, 63, 26],
];

function courseUrl(id) {
  return '/courses/' + encodeURIComponent(id);
}

function searchCourses(courses, query) {
  if (!query) return [];
  const normalize = text => text.normalize('NFKC').toLowerCase();
  const terms = normalize(query).split(/\s+/);
  return courses.map(course => {
    const name = normalize(course.name);
    const text = normalize([course.name, course.description, course.teacher, course.term, ...course.stages.flatMap(stage => [stage.title, ...stage.assignments.map(work => work.title)])].join(' '));
    return { course, score: name === normalize(query) ? 3 : terms.every(term => name.includes(term)) ? 2 : Number(terms.every(term => text.includes(term))) };
  }).filter(result => result.score).sort((a, b) => b.score - a.score).map(result => result.course);
}

export function DiscoveryHero({ courses }) {
  const router = useRouter();
  const input = useRef(null);
  const [headline, setHeadline] = useState(0);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(false);
  const [active, setActive] = useState(-1);
  const term = query.trim();
  const results = searchCourses(courses, term);
  const showResults = editing && Boolean(term);
  const [lineOne, lineTwo, imageOne, imageTwo] = headlines[headline];

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    if (editing) return;
    const timer = window.setInterval(() => {
      if (motion.matches && !document.hidden) setHeadline(index => (index + 1) % headlines.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [editing]);

  function submit(event) {
    event.preventDefault();
    if (results.length) router.push(courseUrl(results[active < 0 ? 0 : active].id));
    else if (term) setEditing(true);
    else input.current.focus();
  }

  function searchKeys(event) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      setEditing(false);
      setActive(-1);
    }
    if (results.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setEditing(true);
      setActive(index => index < 0 && step < 0 ? results.length - 1 : (index + step + results.length) % results.length);
    }
  }

  return <section className="discovery-hero" aria-labelledby="discovery-hero-title">
    <div className="discovery-field" aria-hidden="true">
      {floatingTiles.map(([x, y, size, angle], index) => {
        const id = courseCoverIds[(index * 7 + Math.floor(index / 3)) % courseCoverIds.length];
        return <div className={'discovery-float' + (id === 'interaction' ? ' discovery-float-device' : '')} key={index} style={{
        '--x': x + '%', '--y': y + '%', '--size': size + 'px', '--angle': angle + 'deg',
        '--delay': -index * 1.27 + 's', '--duration': 10 + index % 6 + 's',
        '--travel': (index % 2 ? 1 : -1) * (18 + index % 5 * 5) + 'px',
        }}><img alt="" src={courseCover(id)} /></div>;
      })}
    </div>
    <div className="discovery-hero-content">
      <h1 id="discovery-hero-title" aria-label="看懂这节课，开始做作业">
        <span className="discovery-headline" key={headline} aria-hidden="true">
          <span>{lineOne}</span>
          <span>{lineTwo}<span className="discovery-title-art">
            <img alt="" src={courseCover(imageOne)} />
            <img alt="" src={courseCover(imageTwo)} />
          </span></span>
        </span>
      </h1>
      <form className="discovery-search" role="search" onSubmit={submit}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setEditing(false); setActive(-1); } }}>
        <div className="discovery-search-shell">
          <div className="discovery-input-wrap">
            <Search size={21} aria-hidden="true" />
            <input id="course-search" ref={input} type="text" role="combobox" placeholder="搜索课程、课时或作业" aria-label="搜索课程、课时或作业"
              aria-autocomplete="list" aria-expanded={showResults} aria-controls={showResults ? 'discovery-results' : undefined}
              aria-activedescendant={showResults && active >= 0 ? 'discovery-result-' + active : undefined}
              autoComplete="off" value={query}
              onChange={event => { setQuery(event.target.value); setEditing(true); setActive(-1); }}
              onFocus={() => setEditing(true)} onKeyDown={searchKeys} />
            {query && <button className="discovery-clear" type="button" aria-label="清空搜索" onClick={() => { setQuery(''); setActive(-1); input.current.focus(); }}><X size={17} aria-hidden="true" /></button>}
          </div>
          <button className="discovery-search-submit" aria-label="打开搜索结果" type="submit"><ArrowUpRight size={21} aria-hidden="true" /></button>
        </div>
        {showResults && <div className="discovery-results" id="discovery-results" role="listbox" aria-label="匹配课程">
          {results.length ? results.map((course, index) => <Link href={courseUrl(course.id)} key={course.id} id={'discovery-result-' + index}
            role="option" aria-selected={active === index} className={active === index ? 'discovery-result-active' : undefined}>
            <CourseIcon course={course} size={17} /><span><strong>{course.name}</strong><small>{course.sample ? '示例课程' : '试点课程'}</small></span><ArrowUpRight size={16} aria-hidden="true" />
          </Link>) : <p role="status">没有找到相关课程，试试课名或作业关键词。</p>}
        </div>}
      </form>
      <a className="discovery-pill discovery-hero-cta" href="#courses">探索全部课程</a>
    </div>
    <a href="#courses" className="discovery-scroll-cue" aria-label="向下浏览课程"><ChevronDown size={21} aria-hidden="true" /></a>
  </section>;
}

export function CourseCarousel({ courses }) {
  const track = useRef(null);
  const gesture = useRef(null);
  const suppressClick = useRef(false);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const list = track.current;
    function update() {
      const start = list.scrollLeft <= 2;
      const end = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
      setEdges(last => last.start === start && last.end === end ? last : { start, end });
    }
    const observer = new ResizeObserver(update);
    observer.observe(list);
    update();
    list.addEventListener('scroll', update, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', update);
    };
  }, []);

  function move(direction) {
    const list = track.current;
    const card = list.firstElementChild;
    if (!card) return;
    const gap = parseFloat(getComputedStyle(list).columnGap);
    list.scrollBy({ left: (card.getBoundingClientRect().width + gap) * direction, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }

  function dragStart(event) {
    suppressClick.current = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    gesture.current = { id: event.pointerId, x: event.clientX, left: event.currentTarget.scrollLeft, dragging: false };
  }

  function drag(event) {
    const state = gesture.current;
    if (!state || state.id !== event.pointerId) return;
    const distance = event.clientX - state.x;
    if (!state.dragging && Math.abs(distance) < 7) return;
    const list = event.currentTarget;
    if (!state.dragging) {
      state.dragging = true;
      suppressClick.current = true;
      list.setPointerCapture(event.pointerId);
      list.dataset.dragging = 'true';
    }
    list.scrollLeft = state.left - distance;
  }

  function dragEnd(event) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    delete event.currentTarget.dataset.dragging;
  }

  return <section className="discovery-courses" id="courses" aria-labelledby="course-heading">
    <h2 id="course-heading">按你的方式探索设计</h2>
    <div className="discovery-carousel">
      <div className="discovery-course-track" ref={track} tabIndex={0} aria-label="横向浏览课程"
        onPointerDown={dragStart} onPointerMove={drag} onPointerUp={dragEnd} onPointerCancel={dragEnd} onLostPointerCapture={dragEnd}
        onPointerLeave={event => { if (!gesture.current?.dragging) dragEnd(event); }}
        onClickCapture={event => { if (suppressClick.current && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); suppressClick.current = false; } }}
        onDragStart={event => event.preventDefault()}>
        {courses.map((course, index) => <Link className="discovery-course" href={courseUrl(course.id)} key={course.id} draggable={false}>
          <div className={'discovery-course-art discovery-course-art-' + index % 3}>
            {course.id === 'interaction' ? <img className="discovery-device-cover" src={course.cover} alt="" loading="lazy" draggable={false} /> : course.cover ? <div className="discovery-course-collage">
              <img className="discovery-preview-back" src={course.id === 'motion-design' ? '/api/courses/motion-design/sample/role' : course.cover} alt="" loading="lazy" draggable={false} />
              <img className="discovery-preview-front" src={course.cover} alt="" loading="lazy" draggable={false} />
            </div> : <CourseIcon course={course} size={46} />}
          </div>
          <div className="discovery-course-title">
            <h3>{course.name}</h3><span>{course.sample ? '示例课程' : '试点课程'}</span><ArrowUpRight size={18} aria-hidden="true" />
          </div>
          <p>{course.description}</p>
        </Link>)}
      </div>
      <button className="discovery-rail-arrow discovery-rail-prev" type="button" onClick={() => move(-1)} disabled={edges.start} aria-label="上一门课程"><ChevronLeft size={21} aria-hidden="true" /></button>
      <button className="discovery-rail-arrow discovery-rail-next" type="button" onClick={() => move(1)} disabled={edges.end} aria-label="下一门课程"><ChevronRight size={21} aria-hidden="true" /></button>
    </div>
  </section>;
}
