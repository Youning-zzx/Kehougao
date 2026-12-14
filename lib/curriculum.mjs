import { statusLabels } from './course.mjs';

const originalOutcomes = {
  'motion-design': '影片概念设计文档', 'design-basics': '形态提炼过程图',
  composition: '黑白构成练习', 'color-theory': '冷暖配色方案', 'type-design': '标题字设计',
  'layout-design': '校园活动海报', 'brand-visual': '书店品牌设计方案', photography: '景深对照照片',
  interaction: '交互流程与低保真原型'
};

function existingOutcome(course, stage, work) {
  if (stage.id !== 'stage-1') return '';
  if (work.id === 'assignment-1' && work.title === course.assignment) return originalOutcomes[course.id] || '';
  if (course.id === 'layout-design' && work.id === 'assignment-2' && work.title === '活动海报的层级标注') return '海报层级标注图';
  return '';
}

export function curriculum(course) {
  if (Array.isArray(course.stages)) return course.stages.map(stage => ({
    ...stage,
    assignments: stage.assignments.map(work => ({ ...work, outcomeType: work.outcomeType ?? existingOutcome(course, stage, work) }))
  }));
  const stage = {
    id: 'stage-1',
    period: course.sample ? '示例课时 1' : '课时编号待核对',
    title: course.id === 'motion-design' ? '文生图' : course.name + '入门',
    lesson: course.lesson,
    source: course.source,
    share: course.share,
    assignments: [{
      id: 'assignment-1',
      title: course.assignment,
      status: course.status,
      format: course.format,
      outcomeType: originalOutcomes[course.id] || '',
      requirements: course.requirements,
      steps: course.steps,
      reference: course.reference,
      generationNote: course.generationNote || '',
      source: course.source,
      share: course.share,
      canGenerate: course.canGenerate,
      due: '',
      history: course.history || []
    }]
  };
  if (course.id !== 'layout-design' || !course.sample) return [stage];
  stage.title = '视觉层级';
  stage.assignments.push({
    ...stage.assignments[0], id: 'assignment-2', title: '活动海报的层级标注', format: 'PNG', outcomeType: '海报层级标注图',
    requirements: '截图标记校园活动海报中的主标题、时间地点和补充说明，用三种标记说明优先级。',
    steps: '先选择一张草图，再用三个编号圈出阅读顺序。', history: []
  });
  return [stage, {
    ...stage, id: 'stage-2', period: '示例课时 2', title: '栅格与留白',
    lesson: '用栅格建立对齐关系，用留白区分信息组。比较紧凑与舒展的布局，判断哪种更符合阅读情境。',
    assignments: []
  }];
}

export function courseContext(course, stageId, assignmentId) {
  const stages = curriculum(course);
  const stage = stageId ? stages.find(item => item.id === stageId) : stages[0];
  if (!stage) return null;
  const work = assignmentId ? stage.assignments.find(item => item.id === assignmentId) : stage.assignments[0];
  if (assignmentId && !work) return null;
  return {
    id: course.id, name: course.name, description: course.description, term: course.term,
    sample: course.sample, version: course.version, published: course.published,
    stageId: stage.id, stageTitle: stage.title, period: stage.period,
    assignmentId: work?.id || '', assignment: work?.title || '',
    lesson: stage.lesson, lessonSource: stage.source, source: work?.source || stage.source,
    requirements: work?.requirements || '', steps: work?.steps || '', reference: work?.reference || '',
    format: work?.format || '', due: work?.due || '', status: work?.status || course.status,
    history: work?.history || [], canGenerate: Boolean(work?.canGenerate), generationNote: work?.generationNote || ''
  };
}

export function previewCourse(course) {
  return {
    id: course.id, name: course.name, description: course.description, term: course.term,
    sample: course.sample, version: course.version,
    stages: curriculum(course).map(({ id, title, period, assignments }) => ({
      id, title, period, assignments: assignments.map(work => ({
        id: work.id, title: work.title, outcomeType: work.outcomeType || '待补充',
        format: displayFormat(work.format, work.status)
      }))
    }))
  };
}

export function displayFormat(format, status) {
  if (!format || ['pending', 'conflict'].includes(status)) return '待核对';
  return format.toLowerCase() === 'docx' ? 'Word (.docx)' : format;
}

const clean = (value, max = 1200) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const validId = /^[a-z0-9][a-z0-9-]{0,49}$/;

export function parseCourseEdit(course, data) {
  const name = clean(data.name, 100);
  const term = clean(data.term, 100);
  if (!name || !term) throw Error('请填写课名和学期。');
  if (!Array.isArray(data.stages) || !data.stages.length || data.stages.length > 30) {
    throw Error('请保留至少一个课时阶段，最多 30 个。');
  }
  const stageIds = new Set();
  const stages = data.stages.map(stage => {
    const id = clean(stage?.id, 50);
    const title = clean(stage?.title, 140);
    const period = clean(stage?.period, 80);
    const lesson = clean(stage?.lesson, 7500);
    const source = clean(stage?.source);
    if (!validId.test(id) || stageIds.has(id) || !title || !period || !lesson || !source) {
      throw Error('请补全各阶段的课时、主题、讲解和出处。');
    }
    stageIds.add(id);
    if (!Array.isArray(stage.assignments) || stage.assignments.length > 20) throw Error('每个阶段最多可添加 20 份作业。');
    const assignmentIds = new Set();
    const assignments = stage.assignments.map(work => {
      const workId = clean(work?.id, 50);
      const assignment = Object.fromEntries(
        ['title', 'format', 'source', 'steps', 'reference', 'generationNote', 'requirements', 'due']
          .map(key => [key, clean(work?.[key], key === 'requirements' ? 7500 : 1200)])
      );
      assignment.outcomeType = clean(work?.outcomeType, 100);
      if (!validId.test(workId) || assignmentIds.has(workId) || !assignment.title || !assignment.requirements || !assignment.source) {
        throw Error('请补全每份作业的标题、要求和出处。');
      }
      assignmentIds.add(workId);
      if (!Object.hasOwn(statusLabels, work.status) || (course.sample && work.status !== 'example')) {
        throw Error('请核对作业状态，示例课程使用示例状态。');
      }
      if (work.status === 'verified' && !assignment.format) throw Error('核对通过前请录入交付格式。');
      const history = Array.isArray(work.history) ? work.history.slice(0, 20).map(item => ({
        title: clean(item?.title, 140), text: clean(item?.text, 2400), share: item?.share === true
      })).filter(item => item.title && item.text) : [];
      return { ...assignment, id: workId, history, status: work.status, share: work.share === true,
        canGenerate: course.canGenerate && work.canGenerate === true };
    });
    return { id, title, period, lesson, source, share: stage.share === true, assignments };
  });
  return { name, term, teacher: clean(data.teacher, 100), description: clean(data.description), stages };
}
