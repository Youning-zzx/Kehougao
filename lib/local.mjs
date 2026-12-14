import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { makeStore } from './store.mjs';

export const dataFolder = resolve(process.env.COURSE_DATA_DIR || '.local-data/free-v01');
export const outputFolder = join(dataFolder, 'assignments');
export const assetsFolder = join(process.cwd(), 'assets', 'demo');
let singleton = globalThis[Symbol.for('kehougao.free.store')];

export function store() {
  if (!singleton) {
    mkdirSync(dataFolder, { recursive: true, mode: 0o700 });
    const database = makeStore(join(dataFolder, 'courses.sqlite'));
    try {
      database.interrupted();
    } catch (error) {
      database.close();
      throw error;
    }
    singleton = database;
    globalThis[Symbol.for('kehougao.free.store')] = singleton;
  }
  return singleton;
}
