import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import courses from '../content/courses.json' with { type: 'json' };
import { conceptPlan, statusLabels } from '../lib/course.mjs';
import { courseHref } from '../lib/course-links.mjs';
import { curriculum, displayFormat, parseCourseEdit } from '../lib/curriculum.mjs';
import { exportSkill } from '../lib/export.mjs';
import { packDocument } from '../lib/generation.mjs';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'dist');
const indexPath = resolve(root, 'content/README.md');
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function validateCourses() {
  const ids = new Set();
  for (const course of courses) {
    if (!slug.test(course.id) || ids.has(course.id) || !Number.isSafeInteger(course.version) || course.version < 1) {
      throw Error('请核对课程 ID 和版本。');
    }
    if (course.share !== true || course.stages.some(stage => stage.share !== true ||
      stage.assignments.some(work => work.share !== true || work.history.some(item => item.share !== true)))) {
      throw Error('公开课程资料须通过分发审核。');
    }
    ids.add(course.id);
    parseCourseEdit(course, course);
  }
}

function courseIndex() {
  const lines = [
    '# 课后稿课程索引', '',
    '直接阅读收录的课程与作业。试点资料供学习参考，实际提交以本学期课堂通知为准。', '',
    ...courses.map(course => '- [' + course.name + '](#' + course.id + ') · ' + (course.sample ? '示例' : '试点')),
    '',
  ];
  for (const course of courses) {
    lines.push('## ' + course.id, '', '**' + course.name + '** · ' + course.term, '', course.description, '');
    for (const stage of curriculum(course)) {
      lines.push('### ' + stage.title, '', stage.lesson, '');
      for (const work of stage.assignments) {
        const route = courseHref(course.id, stage.id, work.id, 'assignment-detail');
        lines.push('#### ' + work.title, '', work.requirements, '',
          '- **交付格式**　' + displayFormat(work.format, work.status) + ' · ' + statusLabels[work.status],
          '- **第一步**　' + work.steps,
          '- **参考**　' + work.reference,
          '- **出处**　' + work.source,
          '- **本地链接**　[打开此作业](http://127.0.0.1:3000' + route + ')',
          '');
      }
    }
  }
  return lines.join('\n');
}

async function main() {
  validateCourses();
  const index = courseIndex();
  if (process.argv.includes('--check')) {
    if (await readFile(indexPath, 'utf8') !== index) throw Error('课程索引已过期，请运行 npm run export:release。');
    return;
  }
  await mkdir(output, { recursive: true });
  await writeFile(indexPath, index);
  const pilot = courses.find(course => course.id === 'motion-design');
  const theme = '海边信号站';
  const plan = conceptPlan(theme);
  const sample = await packDocument({ ...plan, theme, version: pilot.version, mode: 'demo',
    items: plan.items.map(item => ({ ...item, filename: item.key + '.jpg' }))
  }, resolve(root, 'assets/demo'), pilot);
  await Promise.all([
    writeFile(resolve(output, 'motion-design-skill.zip'), exportSkill(pilot).zip),
    writeFile(resolve(output, 'motion-design-example.docx'), sample)
  ]);
  console.log('课程索引和试点 Release 附件已生成。');
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
