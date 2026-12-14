import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { AlignmentType, Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from 'docx';
import { imageSize, providerConfig, wanImage } from './providers.mjs';

const wordFont = { ascii: 'Arial', hAnsi: 'Arial', eastAsia: 'Hiragino Sans GB', hint: 'eastAsia' };
const wordLanguage = { value: 'zh-CN', eastAsia: 'zh-CN' };

export async function runGeneration(store, id, image, document) {
  const job = store.claim(id);
  if (!job) return;
  job.error = '';
  for (const item of job.items) {
    if (item.status === 'ready') continue;
    item.status = 'running';
    item.error = '';
    store.saveJob(job);
    try {
      const output = await image(job, item, (task) => {
        item.task = task;
        store.saveJob(job);
      });
      item.status = 'ready';
      item.filename = output.filename ?? output;
      job.usage += output.usage ?? 0;
    } catch (error) {
      item.status = 'failed';
      item.error = error.message;
      if (error.code === 'AllocationQuota.FreeTierOnly') {
        store.saveJob(job);
        break;
      }
    }
    store.saveJob(job);
  }
  try {
    if (job.items.some(item => item.status !== 'ready')) {
      job.status = 'failed';
      job.error = job.items.find(item => item.error)?.error || '有图片生成失败。';
    } else {
      await document(job);
      job.status = 'ready';
    }
  } catch {
    job.status = 'failed';
    job.error = 'Word 打包失败，可以重试打包。';
  }
  job.elapsed += Date.now() - job.started;
  store.saveJob(job);
}

function paragraph(text, options = {}) {
  return new Paragraph({
    ...options,
    children: [new TextRun({ text, font: wordFont, language: wordLanguage, color: '18274C', size: 21 })]
  });
}

export async function packDocument(job, folder, course) {
  const sections = [];
  for (const [index, item] of job.items.entries()) {
    const image = await readFile(join(folder, item.filename));
    const type = item.filename.endsWith('.png') ? 'png' : 'jpg';
    const dimensions = type === 'png' ? [image.readUInt32BE(16), image.readUInt32BE(20)] : [680, 680];
    const scale = Math.min(365 / dimensions[0], 375 / dimensions[1]);
    sections.push(
      new Paragraph({ text: index === 0 ? '影片概念设计' : job.theme, heading: HeadingLevel.TITLE, pageBreakBefore: index > 0 }),
      paragraph(course.name + ' · v' + job.version + ' · ' +
        (job.mode === 'demo' ? '离线演示，配图为固定 AI 素材' : 'AI 生成')),
      paragraph('影片主题｜' + job.theme),
      paragraph('统一风格｜' + job.style),
      paragraph(job.mode === 'demo' ? '素材来源｜课后稿演示配图' :
        '生成参数｜' + job.model + ' · ' + imageSize.replace('*', ' × ') + ' · 每项 1 张 · 独立生成，关闭思考模式'),
      new Paragraph({ text: item.title, heading: HeadingLevel.HEADING_1 }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new ImageRun({
          data: image, type,
          transformation: { width: Math.round(dimensions[0] * scale), height: Math.round(dimensions[1] * scale) },
          altText: { title: item.title, description: item.usage, name: item.key }
        })]
      }),
      paragraph('用途｜' + item.usage),
      paragraph('提示词结构｜影片主题、画面主体与构图、统一风格、画面约束'),
      paragraph('提示词｜' + item.prompt)
    );
  }
  const doc = new Document({
    creator: '课后稿',
    title: job.theme + ' · 影片概念设计',
    description: course.name + ' · v' + job.version,
    styles: {
      default: {
        document: { run: { font: wordFont, language: wordLanguage, color: '18274C' },
          paragraph: { spacing: { after: 130, line: 290 } } },
        title: { run: { font: wordFont, language: wordLanguage, color: '171B34', size: 42, bold: true } },
        heading1: { run: { font: wordFont, language: wordLanguage, color: '18274C', size: 28, bold: true } }
      }
    },
    sections: [{ properties: { page: { margin: { left: 1050, right: 1050, top: 850, bottom: 850 } } }, children: sections }]
  });
  return Packer.toBuffer(doc);
}

export async function createDocument(job, folder, course) {
  await writeFile(join(folder, 'assignment.docx'), await packDocument(job, folder, course));
}

export function performGeneration(store, id, assetsFolder, outputFolder) {
  return runGeneration(store, id, async (job, item, rememberTask) => {
    const folder = join(outputFolder, id);
    await mkdir(folder, { recursive: true });
    if (job.mode === 'demo') {
      await delay(500);
      const filename = item.key + '.jpg';
      await writeFile(join(folder, filename), await readFile(join(assetsFolder, filename)));
      return { filename, usage: 0 };
    }
    const config = providerConfig();
    if (!config.imageReady) throw new Error('请配置百炼生图账号后重试。');
    const { bytes, usage } = await wanImage(config, item, rememberTask);
    const filename = item.key + '.png';
    await writeFile(join(folder, filename), bytes);
    return { filename, usage };
  }, (job) => createDocument(job, join(outputFolder, id), store.version(job.course, job.version)));
}
