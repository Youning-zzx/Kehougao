export const statusLabels = {
  demo: '试点资料 · 本学期要求待核对',
  example: '示例资料',
  verified: '本学期已核对',
  pending: '待核对',
  conflict: '来源存在冲突'
};

const formatMissing = (course) => !course.format || ['pending', 'conflict'].includes(course.status);
const formatTopic = /格式|文件|尺寸|大小|截止|多少|几张|几份|数量|交什么|交哪些|怎么交|作业.{0,4}(?:要求|怎么做|是什么|要做)|看作业/;
const generationRequest = /(?:生成|制作|做|出|写|给).{0,8}(?:完整(?:的)?作业|成品|一份作业|作业文档|Word|docx|整份作业)|(?:直接|就要|我要)\s*(?:一份)?(?:完整(?:的)?作业|成品)/i;
const howTo = /(?:怎么|怎样|如何|为什么).{0,8}(?:生成|做|出|写|给|导出)|(?:生成|导出).{0,10}(?:教程|方法|步骤)/i;
const capabilityQuestion = /(?:能不能|能否|可不可以|是否|支持|可以|能)\s*(?:直接)?\s*(?:生成|导出|制作)/;
const delegatedRequest = /帮我|替我|为我|请(?:直接)?(?:生成|导出|制作)|现在(?:就)?(?:生成|导出|制作)|让你/;
const referenceRequest = /(?:作业|成品)参考|(?:看|找).{0,7}(?:案例|样例|范例|成品)|(?:往届|历年|学长|学姐).{0,5}(?:作业|成品)/;
const cancelled = /算了|不用了|先不(?:用|做|生成)|(?:取消|不要|不必|不需要|无需)\s*(?:帮我)?(?:生成|写|做|导出)/;
const acknowledgment = /^(?:好(?:的|吧)?|行|可以|知道了|明白|再看看|嗯|ok|谢谢)[。！!?？\s]*$/i;
const undecided = /^(?:我)?(?:还(?:没|没有)|没有|没想好|暂时|先|再|等|我想了解)/;

function givenTheme(question) {
  return question.match(/(?:主题|题材)\s*(?:是|为|用|[：:])\s*[「“"『]?([^。！？\n」”"』]{1,120})/)?.[1]?.trim()
    || question.match(/以\s*[「“"『]?([^，。！？\n」”"』]{1,120})[」”"』]?\s*(?:为|作为)(?:影片)?主题/)?.[1]?.trim();
}

export function prepareReply(store, course, input) {
  const question = input.question;
  const target = store.list().find(other => other.id !== course.id && question.includes(other.name));
  const referringToCurrent = question.includes(course.name) || /这门课|本课程|这次作业/.test(question);
  if (target && (!referringToCurrent || /切换|换到|去看/.test(question))) {
    return { kind: 'switch', target: target.id, name: target.name };
  }
  if (!course.assignment) return { kind: 'answer' };

  if (cancelled.test(question) && (input.waiting || generationRequest.test(question))) {
    return { kind: 'cancelled', text: '已取消这次生成请求。你可以继续问课程或作业要求。' };
  }
  const askingAboutCapability = capabilityQuestion.test(question) && !delegatedRequest.test(question);
  const informationalRequest = askingAboutCapability || howTo.test(question) || referenceRequest.test(question);
  const explicit = input.action === 'generate' || (generationRequest.test(question) &&
    !informationalRequest && !cancelled.test(question));
  const askingForDetails = /[?？]|怎么|什么|有没|多少|多大|的时候|还是|可以吗|为什么|能否/.test(question);
  const collectingTheme = input.waiting && !informationalRequest && (givenTheme(question) ||
    (!askingForDetails && !acknowledgment.test(question) && !undecided.test(question)));
  const needsFormat = explicit || collectingTheme || formatTopic.test(question);
  if (needsFormat && formatMissing(course)) {
    const detail = '请核对「' + course.assignment + '」的本学期交付格式和必交内容。';
    store.report(course, 'format', detail);
    return { kind: 'review', text: '课程资料里的作业说明（待核对）\n' + course.requirements + '\n\n' +
      detail + ' 我已把待核对项发给管理员。你可以先这样开始：' + course.steps };
  }

  if (!explicit && !collectingTheme) return { kind: 'answer' };
  if (!course.canGenerate || course.format.toLowerCase() !== 'docx') {
    return { kind: 'guide', text: '先准备「' + course.assignment + '」的制作方案。\n\n' +
      course.requirements + '\n\n第一步｜' + course.steps + '\n\n交付格式｜' + course.format +
      '\n\n可复制提示词\n请为「' + course.assignment + '」生成制作提纲与自检清单，按以下要求组织：' +
      course.requirements + ' 最终按 ' + course.format + ' 整理。' };
  }
  const theme = givenTheme(question) || (collectingTheme && !explicit ? question : '') || input.previousTheme
    || input.history?.filter(message => message.role === 'user').reverse().map(message => givenTheme(message.content)).find(Boolean)
    || '';
  if (!theme.trim()) return { kind: 'theme', text: '先告诉我一个影片主题或一句故事设定。我会以它为起点制作角色、场景和道具三张概念图。' };
  return { kind: 'generate', theme: theme.trim().slice(0, 120) };
}

export function localReply(course, question) {
  if (!course.assignment) {
    return '当前课时｜' + course.stageTitle + '\n' + course.lesson + '\n\n该课时暂未关联作业。';
  }
  const label = statusLabels[course.status];
  const format = formatMissing(course) ? '交付格式待核对。' : '交付格式｜' + course.format;
  if (/往届|学长|学姐|去年|历年/.test(question) && course.history.length) {
    return course.history.map(item => '历年参考｜' + item.title + '\n' + item.text).join('\n\n') +
      '\n\n当期作业｜' + course.assignment + '\n' + format;
  }
  if (/参考|案例|关键词|搜索|小红书/.test(question)) {
    return '可以从这组搜索词开始\n' + course.reference +
      '\n\n看参考时，先找出一条能用在「' + course.assignment + '」里的方法。' +
      '\n' + course.steps;
  }
  if (/课堂|复习|讲了什么|知识点|原理|解释|怎么理解/.test(question) && !/作业|交什么/.test(question)) {
    return '这节课的核心\n' + course.lesson +
      '\n\n用在作业里\n' + course.steps;
  }
  if (/尺寸|截止|大小|几张|多少|数量/.test(question)) {
    return label + '\n' + course.requirements + '\n\n' + format +
      (course.due ? '\n截止时间｜' + course.due : '') +
      '\n课程资料未写明的尺寸、日期等细节，请以老师发布的要求为准。';
  }
  if (/提示词|prompt/i.test(question)) {
    if (course.canGenerate) {
      const plan = conceptPlan(givenTheme(question) || '你的影片主题');
      return '统一风格词｜' + plan.style + '\n\n' +
        plan.items.map(item => item.title + '\n' + item.prompt).join('\n\n');
    }
    return '可复制提示词\n请为「' + course.assignment + '」给出一份制作提纲。要求：' +
      course.requirements + ' 先做这一步：' + course.steps;
  }
  return '作业｜' + course.assignment + '\n' + course.requirements +
    '\n' + format + '\n\n第一步\n' + course.steps +
    '\n\n参考路径\n' + course.reference;
}

export function conceptPlan(theme, extra = '') {
  const style = '电影美术概念图，海军蓝主体色与暖琥珀强调色，左侧柔和主光，轻微颗粒、哑光材质，统一的电影调色';
  const assets = [
    ['role', '角色概念图', '设计一个属于该影片世界的关键角色，完整全身，姿态自然，清晰的剪影、服装结构和材质细节。', '用于确认人物造型、服装轮廓与分镜中的行为姿态。'],
    ['scene', '场景概念图', '给出一个关键场景的广角建立镜头，表现前中后景关系、空间尺度、时间、环境光以及可移动的路线。', '用于沟通场景尺度、布景和建立镜头的拍摄方案。'],
    ['prop', '道具概念图', '聚焦影片里承担叙事作用的一件主道具，近景，明确功能、结构、材质和使用痕迹。', '用于确认道具造型与材质，供美术制作和近景拍摄参考。']
  ];
  return { style, items: assets.map(([key, title, brief, usage]) => ({
    key, title, prompt: '影片主题：' + theme + '。' + brief + ' 统一风格：' + style +
      '。画面以单一主体为主，不放文字或品牌标识。' + (extra ? '课程的补充视觉要求：' + extra : ''),
    usage, status: 'queued'
  })) };
}
