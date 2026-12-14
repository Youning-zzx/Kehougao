import Link from 'next/link';
import { BookOpen, Camera, Film, Grid2X2, MousePointer2, Palette, PanelsTopLeft, Shapes, Stamp, Type } from 'lucide-react';
import draftMark from '../app/icon.png';
import { brandName } from '../lib/presentation.mjs';

const icons = { Camera, Film, Grid2X2, MousePointer2, Palette, PanelsTopLeft, Shapes, Stamp, Type };

export function BrandMark() {
  return <img className="brand-mark" src={draftMark.src} width={28} height={28} alt="" />;
}

export function CourseIcon({ course, size = 22 }) {
  const Icon = icons[course.icon] || BookOpen;
  return <span className={'course-icon ' + course.color}><Icon size={size} strokeWidth={1.65} aria-hidden="true" /></span>;
}

export function Header() {
  return <header className="site-header">
    <div className="site-width header-inner">
      <Link className="wordmark" href="/"><BrandMark /><span>{brandName}</span></Link>
      <nav aria-label="主导航">
        <Link href="/" className="course-nav-directory" >课程目录</Link>
      </nav>
    </div>
  </header>;
}

export function Footer() {
  return <footer className="site-width footer"><span>{brandName}</span></footer>;
}
