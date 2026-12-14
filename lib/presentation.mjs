export const brandName = '课后稿';
export const courseCoverIds = ['motion-design', 'design-basics', 'composition', 'color-theory', 'type-design', 'layout-design', 'brand-visual', 'photography', 'interaction'];

export function courseCover(id) {
  if (!courseCoverIds.includes(id)) return '';
  return '/discovery/' + (id === 'interaction' ? 'interaction-device' : id) + '.webp';
}

export function fileSize(bytes) {
  if (bytes >= 1024 ** 2) return (bytes / 1024 ** 2).toFixed(1) + ' MiB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KiB';
  return bytes + ' B';
}
