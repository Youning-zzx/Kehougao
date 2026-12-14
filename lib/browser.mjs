import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataFolder } from './local.mjs';

export const browserCookieName = 'kehougao_browser';

function key() {
  mkdirSync(dataFolder, { recursive: true, mode: 0o700 });
  const path = join(dataFolder, 'browser-key');
  try {
    writeFileSync(path, randomBytes(32), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  return readFileSync(path);
}

function signature(id) {
  return createHmac('sha256', key()).update(id).digest('base64url');
}

export function browserIdentity(token) {
  if (!token || !/^[a-f0-9]{32}\.[\w-]{43}$/.test(token)) return null;
  const [id, mac] = token.split('.');
  return timingSafeEqual(Buffer.from(mac), Buffer.from(signature(id))) ? id : null;
}

export function requestBrowser(request) {
  const header = request.headers.get('cookie') || '';
  return browserIdentity(header.match(/(?:^|;\s*)kehougao_browser=([^;]+)/)?.[1]);
}

export function createBrowser() {
  const id = randomBytes(16).toString('hex');
  const cookie = browserCookieName + '=' + id + '.' + signature(id) + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800';
  return { id, cookie };
}
