import { zipSync, strToU8 } from 'fflate';
import { curriculum } from './curriculum.mjs';

function normalizedText(value) {
  return String(value || '').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
}

function exportPeriod(period) {
  return String(period || '').includes('待核对') ? '' : period;
}

function overlapsHistory(reference, history) {
  const normalizedReference = normalizedText(reference);
  if (!normalizedReference) return true;
  const terms = value => new Set(String(value || '').toLowerCase().match(/[\p{Script=Han}]|[a-z0-9]+/gu) || []);
  const referenceTerms = terms(reference);
  if (!referenceTerms.size) return true;
  return history.some(item => {
    const normalizedExample = normalizedText(item.text);
    if (normalizedExample.includes(normalizedReference) || normalizedReference.includes(normalizedExample)) return true;
    const historyTerms = terms(item.text);
    if (!historyTerms.size) return false;
    const common = [...referenceTerms].filter(term => historyTerms.has(term)).length;
    return common / new Set([...referenceTerms, ...historyTerms]).size >= 0.75;
  });
}

function assignmentMaterial(work) {
  const history = work.share ? work.history.filter(item => item.share) : [];
  const reference = work.share && !overlapsHistory(work.reference, history) ? work.reference : '';
  const details = work.share ? [
    ...(work.requirements ? ['本学期硬性要求：' + work.requirements] : []),
    ...(work.format && !['pending', 'conflict'].includes(work.status) ? ['交付格式：' + work.format] : []),
    ...(work.due ? ['截止时间：' + work.due] : []),
    ...(work.steps ? ['制作步骤：' + work.steps] : []),
    ...(reference ? ['参考路径：' + reference] : []),
    ...(work.generationNote ? ['生成补充要求：' + work.generationNote] : []),
    ...(work.canGenerate ? ['配图：角色、场景、道具分别设计，共享同一组色彩与光影关键词。'] : [])
  ] : ['这份作业的材料在站内查看。'];
  return ['### ' + work.title, ...details,
    ...history.map(item => '历年参考（仅作灵感示例，不代表本学期要求）｜' + item.title + '\n' + item.text)];
}

export function exportAssignment(course, stageId, assignmentId) {
  if (!stageId || !assignmentId) return null;
  const stage = curriculum(course).find(item => item.id === stageId);
  const work = stage?.assignments.find(item => item.id === assignmentId);
  if (!stage || !work) return null;
  const history = work.share ? work.history.filter(item => item.share) : [];
  const reference = work.share && !overlapsHistory(work.reference, history) ? work.reference : '';
  const lines = [
    '# ' + course.name + '｜' + [exportPeriod(stage.period), stage.title].filter(Boolean).join(' · '),
    '',
    '## 当前作业：' + work.title,
    '',
    '请作为《' + course.name + '》的作业创作助手，直接依据以下课时背景、硬性要求、制作步骤与参考样例，围绕学生给出的主题或草稿，一次性输出符合要求、可直接交付或微调使用的作业成品。',
    '',
    '### 执行要求',
    '严格遵守本学期硬性要求以及镜头、排版和内容约束，优先直接给出完整成品。未提供的交付封装细节无需反复说明，聚焦当前作业本身的高质量内容生成。只使用下方已分享的资料；历年参考仅作灵感示例，不代表本学期硬性要求。',
    '',
    '### 课时内容',
    stage.share ? '来源：' + stage.source + '\n' + stage.lesson : '该课时的讲解在站内查看。',
    '',
  ];
  if (work.share) {
    if (work.requirements) lines.push('### 本学期硬性要求', work.requirements);
    if (work.format && !['pending', 'conflict'].includes(work.status)) lines.push('', '### 交付格式', work.format);
    if (work.due) lines.push('', '### 截止时间', work.due);
    if (work.steps) lines.push('', '### 制作步骤', work.steps);
    if (reference) lines.push('', '### 参考路径', reference);
    for (const item of history) lines.push('', '### 历年参考（仅作灵感示例）｜' + item.title, item.text);
  } else {
    lines.push('作业材料在站内查看。');
  }
  return lines.join('\n');
}

export function exportSkill(course) {
  const instruction = [
    '# ' + course.name + '课程 Skill',
    '',
    '课程：' + course.name + ' · ' + course.term + ' · v' + course.version,
    '发布日期：' + course.published.slice(0, 10) + (course.sample ? ' · 示例课程' : ''),
    '',
    '作为本课程的作业创作助手，围绕学生给出的主题或草稿，优先直接生成符合课程要求、可交付或微调使用的完整作业成品。',
    '严格遵守已分享的本学期硬性要求及镜头、排版、内容约束。不要输出“请向课程管理员确认”等与出稿无关的提醒；未提供的交付封装细节不影响内容创作时，直接聚焦高质量成品。',
    '只使用下方明确提供的课程资料，不猜测或补充未分享内容。历年参考仅作灵感示例，不得当成本学期硬性要求。若学生询问多个作业共有的信息，再结合其主题选择最相关的作业内容作答。',
    '有相应生图和文件工具时，按作业约束制作文件；只有文字能力时，直接交付可复制的正文、提示词或组装步骤。',
    '',
    '使用课程参考资料，按学生所给主题或草稿直接生成作业成品。'
  ].join('\n');
  const courseMaterial = curriculum(course).flatMap(stage => [
    '## ' + [exportPeriod(stage.period), stage.title].filter(Boolean).join(' · '),
    ...(stage.share ? ['来源：' + stage.source, '课堂内容：' + stage.lesson] : ['该课时的讲解在站内查看。']),
    ...stage.assignments.flatMap(assignmentMaterial)
  ]);
  const reference = ['# 课程参考资料', ...courseMaterial].join('\n\n');
  const skillInstruction = instruction.replace('使用课程参考资料，按学生所给主题或草稿直接生成作业成品。', '使用 [课程参考资料](references/course.md)，按学生所给主题或草稿直接生成作业成品。');
  const entry = [
    '---', 'name: ' + course.id, 'description: ' + JSON.stringify('用于' + course.name + '课程的课堂复习、作业拆解与参考路径。'),
    'metadata:', '  version: "' + course.version + '"', '---', '', skillInstruction
  ].join('\n');
  const markdown = instruction +
    '\n\n' + reference;
  const root = course.id + '/';
  return {
    markdown,
    zip: zipSync({
      [root + 'SKILL.md']: strToU8(entry),
      [root + 'references/course.md']: strToU8(reference),
      [root + 'README.md']: strToU8('解压后将本目录导入支持 Agent Skills 的客户端。普通聊天 AI 可以粘贴 COPY.md。\n'),
      [root + 'COPY.md']: strToU8(markdown)
    })
  };
}
