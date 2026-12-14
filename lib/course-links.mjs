const sections = new Set(['lesson-detail', 'assignment-detail', 'course-questions', 'course-access']);

export function selectCourseScope(preview, query) {
  const stage = preview.stages.find(item => item.id === query.stage) || preview.stages[0];
  const work = stage.assignments.find(item => item.id === query.assignment) || stage.assignments[0];
  return { stage, work };
}

function scopeQuery(stage, assignment) {
  const query = new URLSearchParams();
  if (stage) query.set('stage', stage);
  if (assignment) query.set('assignment', assignment);
  return query;
}

export function courseHref(id, stage, assignment, section) {
  const query = scopeQuery(stage, assignment);
  return '/courses/' + encodeURIComponent(id) + (query.size ? '?' + query : '') +
    (sections.has(section) ? '#' + section : '');
}

export function checkoutReturn(preview, query) {
  const { stage, work } = selectCourseScope(preview, query);
  const section = !work && ['assignment-detail'].includes(query.from) ? undefined : query.from;
  return courseHref(preview.id, stage.id, work?.id, section);
}
