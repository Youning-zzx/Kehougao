const formats = [
  ['docx', /(?:word\b|\bdocx\b)/i],
  ['PDF', /\bpdf\b/i],
  ['PNG', /\bpng\b/i],
  ['JPEG', /\bjpe?g\b/i],
  ['PPTX', /(?:powerpoint\b|\bpptx?\b)/i],
  ['MP4', /\bmp4\b/i],
  ['ZIP', /\bzip\b/i],
  ['SVG', /\bsvg\b/i]
];

export function detectFormats(text) {
  return formats.filter(([, pattern]) => pattern.test(text)).map(([format]) => format);
}
