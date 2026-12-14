import { mkdir, readFile, realpath, stat } from 'node:fs/promises';
import { basename, extname, join, sep } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { courseContext } from '../lib/curriculum.mjs';
import { dataFolder } from '../lib/local.mjs';
import { makeStore } from '../lib/store.mjs';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const fileTypes = new Set(['.md', '.txt', '.pdf', '.docx', '.pptx', '.xlsx', '.zip', '.png', '.jpg', '.jpeg', '.webp', '.csv', '.json']);
const maxReleaseBytes = 80 * 1024 * 1024;
const maxCopyBytes = 1024 * 1024;

async function prepareRelease(root, course) {
  let size = 0;
  async function read(path) {
    const source = await realpath(join(root, path));
    if (!source.startsWith(root + sep)) throw new Error('文件需要位于这门课的草稿目录内。');
    const info = await stat(source);
    if (!info.isFile()) throw new Error(path + ' 不是普通文件。');
    if (size + info.size > maxReleaseBytes) throw new Error('加入 ' + path + ' 后超出 80 MiB，请压缩文件或减少本次发布的附件。');
    const bytes = await readFile(source);
    size += bytes.length;
    if (size > maxReleaseBytes) throw new Error('发布文件合计最多 80 MiB。');
    return bytes;
  }

  const note = (await read('发布清单.md')).toString('utf8');
  const manifestBlock = note.match(/^```json\s*\r?\n([\s\S]*?)^```[ \t]*$/m);
  if (!manifestBlock) throw new Error('请在发布清单中保留 JSON 代码块。');
  const manifest = JSON.parse(manifestBlock[1]);
  if (manifest.status !== 'ready' || manifest.course !== course.id || manifest.courseVersion !== course.version ||
      !Number.isSafeInteger(manifest.version) || manifest.version < 1 ||
      !Array.isArray(manifest.references) || !Array.isArray(manifest.assignments)) {
    throw new Error('请核对发布清单中的课程 ID、课程资料版本和 Skill 版本，确认发布时将状态改为 ready。');
  }
  const skill = (await read('SKILL.md')).toString('utf8').trim();
  const frontmatter = skill.match(/^---\r?\n([\s\S]+?)\r?\n---\r?\n([\s\S]+)$/);
  const name = frontmatter?.[1].match(/^name:\s*["']?([a-z0-9-]+)["']?\s*$/m)?.[1];
  if (name !== course.id || !/^description:\s*\S/m.test(frontmatter[1]) || skill.includes('<!-- 填写课程 Skill')) {
    throw new Error('请填好 SKILL.md 正文，保留课程 ID 对应的 name 和 description，并删除填写提示。');
  }
  const prefix = course.id + '/';
  const entries = { [prefix + 'SKILL.md']: strToU8(skill + '\n') };
  const copy = [frontmatter[2].trim(), '课程资料 v' + course.version + ' · Skill v' + manifest.version];
  const files = new Map();
  const assignments = [];

  function checkFile(name) {
    if (typeof name !== 'string' || name !== basename(name) || /[\\:\u0000-\u001f]/.test(name) ||
        name.startsWith('.') || !fileTypes.has(extname(name).toLowerCase())) throw new Error('清单中的文件名或类型无效。');
    return name;
  }

  for (const item of new Set(manifest.references)) {
    const name = checkFile(item);
    const bytes = await read('references/' + name);
    entries[prefix + 'references/' + name] = bytes;
    if (['.md', '.txt'].includes(extname(name).toLowerCase())) copy.push('## ' + name + '\n\n' + bytes.toString('utf8'));
  }
  for (const item of manifest.assignments) {
    if (!item || typeof item.id !== 'string' || item.id.length > 64 || !slug.test(item.id) || files.has(item.id) || !item.stage || !item.assignment ||
        !courseContext(course, item.stage, item.assignment) || item.access !== 'public') {
      throw new Error('请为每份作业填写不重复的 id、有效的课时与作业 ID，以及 public 分发标记。');
    }
    const name = checkFile(item.file);
    const bytes = await read('assignments/' + name);
    files.set(item.id, bytes);
    assignments.push({ id: item.id, stage: item.stage, assignment: item.assignment, access: item.access, name, size: bytes.length });
  }

  const markdown = copy.join('\n\n') + '\n';
  if (Buffer.byteLength(markdown) > maxCopyBytes) throw new Error('可复制的 Markdown 最多 1 MB，请将长篇材料拆成文件。');
  entries[prefix + 'COPY.md'] = strToU8(markdown);
  return { metadata: { version: manifest.version, assignments }, markdown, zip: zipSync(entries), files };
}

async function main() {
  const [directory] = process.argv.slice(2);
  if (!directory) throw new Error('用法：npm run publish:skill -- "课程草稿目录的绝对路径"');
  const root = await realpath(directory);
  const courseId = basename(root);
  if (!slug.test(courseId)) throw new Error('草稿目录需要以课程 ID 命名。');
  await mkdir(dataFolder, { recursive: true, mode: 0o700 });
  const database = makeStore(join(dataFolder, 'courses.sqlite'));
  try {
    const course = database.current(courseId);
    if (!course) throw new Error('找不到课程 ' + courseId);
    const release = await prepareRelease(root, course);
    database.publishRelease(course, release);
    console.log(`${course.name} · 课程资料 v${course.version} · Skill v${release.metadata.version} · ${release.files.size} 份作业文件已发布`);
  } finally {
    database.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
