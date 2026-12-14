'use client';

export default function CourseLight({ children }) {
  function follow(event) {
    if (event.pointerType !== 'mouse' || !matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
    const card = event.currentTarget;
    const { left, top } = card.getBoundingClientRect();
    card.style.setProperty('--light-x', event.clientX - left + 'px');
    card.style.setProperty('--light-y', event.clientY - top + 'px');
  }

  return <div className="course-heading course-masthead" onPointerMove={follow}>{children}</div>;
}
