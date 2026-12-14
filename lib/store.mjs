import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import publishedCourses from '../content/courses.json' with { type: 'json' };

function transaction(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function makeStore(databasePath, courses = publishedCourses) {
  const db = new DatabaseSync(databasePath);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS revisions (
      course TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL,
      PRIMARY KEY (course, revision)
    );
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, course TEXT NOT NULL, version INTEGER NOT NULL,
      kind TEXT NOT NULL, detail TEXT NOT NULL, source TEXT NOT NULL,
      created TEXT NOT NULL, resolved INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS model_usage (
      day TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY (day, kind)
    );
    CREATE TABLE IF NOT EXISTS jobs (
      id TEXT PRIMARY KEY, course TEXT NOT NULL, version INTEGER NOT NULL,
      status TEXT NOT NULL, payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS releases (
      course TEXT NOT NULL, revision INTEGER NOT NULL, version INTEGER NOT NULL,
      metadata TEXT NOT NULL, markdown TEXT NOT NULL, zip BLOB NOT NULL,
      PRIMARY KEY (course, revision)
    );
    CREATE TABLE IF NOT EXISTS released_files (
      course TEXT NOT NULL, revision INTEGER NOT NULL, id TEXT NOT NULL, content BLOB NOT NULL,
      PRIMARY KEY (course, revision, id)
    );
  `);
  const seed = db.prepare('INSERT OR IGNORE INTO revisions VALUES (?, ?, ?)');
  transaction(db, () => {
    const reportColumns = new Set(db.prepare('PRAGMA table_info(reports)').all().map(column => column.name));
    if (!reportColumns.has('stage')) db.exec("ALTER TABLE reports ADD COLUMN stage TEXT NOT NULL DEFAULT 'stage-1'");
    if (!reportColumns.has('assignment')) db.exec("ALTER TABLE reports ADD COLUMN assignment TEXT NOT NULL DEFAULT 'assignment-1'");
    if (!reportColumns.has('visibility')) db.exec("ALTER TABLE reports ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private'");
    db.exec(`
      DROP INDEX IF EXISTS open_format_report;
      CREATE UNIQUE INDEX IF NOT EXISTS open_format_report_by_scope ON reports(course, version, stage, assignment)
        WHERE kind = 'format' AND resolved = 0;
    `);
    for (const course of courses) seed.run(course.id, course.version, JSON.stringify(course));
  });
  const byVersion = db.prepare('SELECT payload FROM revisions WHERE course = ? AND revision = ?');
  const latest = db.prepare('SELECT payload FROM revisions WHERE course = ? ORDER BY revision DESC LIMIT 1');
  const parse = (row) => row ? JSON.parse(row.payload) : null;
  const current = (id) => parse(latest.get(id));
  const jobById = db.prepare('SELECT payload FROM jobs WHERE id = ?');
  const saveJob = db.prepare('UPDATE jobs SET status = ?, payload = ? WHERE id = ?');
  const usageFor = db.prepare('SELECT amount FROM model_usage WHERE day = ? AND kind = ?');
  const use = db.prepare(`INSERT INTO model_usage VALUES (?, ?, ?)
    ON CONFLICT(day, kind) DO UPDATE SET amount = amount + excluded.amount`);

  function reserve({ kind, limit, day }, count) {
    if ((usageFor.get(day, kind)?.amount ?? 0) + count > limit) return false;
    if (count) use.run(day, kind, count);
    return true;
  }
  return {
    close: () => db.close(),
    health: () => db.prepare('SELECT 1 AS ok').get()?.ok === 1,
    current,
    version: (id, version) => parse(byVersion.get(id, version)),
    list: () => courses.map(({ id }) => current(id)),
    reserveModelUsage: (quota, count = 1) => transaction(db, () => reserve(quota, count)),
    releaseMetadata: (course) => parse(db.prepare('SELECT metadata AS payload FROM releases WHERE course = ? AND revision = ?').get(course.id, course.version)),
    releaseSkill: (course, format) => {
      const query = format === 'markdown' ? 'SELECT markdown AS content, version FROM releases WHERE course = ? AND revision = ?'
        : 'SELECT zip AS content, version FROM releases WHERE course = ? AND revision = ?';
      return db.prepare(query).get(course.id, course.version);
    },
    releaseDownload(course, id, stage, assignment) {
      return db.prepare(`
        SELECT json_extract(item.value, '$.name') AS name, file.content
        FROM released_files file
        JOIN releases release USING (course, revision)
        JOIN json_each(release.metadata, '$.assignments') item ON json_extract(item.value, '$.id') = file.id
        WHERE file.course = ? AND file.revision = ? AND file.id = ?
          AND json_extract(item.value, '$.stage') = ? AND json_extract(item.value, '$.assignment') = ?
          AND json_extract(item.value, '$.access') = 'public'
      `).get(course.id, course.version, id, stage, assignment);
    },
    publishRelease(course, release) {
      transaction(db, () => {
        if (current(course.id)?.version !== course.version) throw new Error('课程资料版本已更新，请重新核对后发布。');
        const previous = db.prepare('SELECT MAX(version) AS version FROM releases WHERE course = ?').get(course.id).version;
        if (previous >= release.metadata.version) throw new Error('发布版本需要大于该课程上一次的 Skill 版本。');
        db.prepare('INSERT OR REPLACE INTO releases VALUES (?, ?, ?, ?, ?, ?)')
          .run(course.id, course.version, release.metadata.version, JSON.stringify(release.metadata), release.markdown, release.zip);
        db.prepare('DELETE FROM released_files WHERE course = ? AND revision = ?').run(course.id, course.version);
        const save = db.prepare('INSERT INTO released_files VALUES (?, ?, ?, ?)');
        for (const [id, bytes] of release.files) save.run(course.id, course.version, id, bytes);
      });
    },
    publish(id, edit, expected) {
      return transaction(db, () => {
        const previous = current(id);
        if (!previous || previous.version !== expected) throw new Error('课程版本已变化，请刷新后重新发布。');
        const next = { ...previous, ...edit, id, version: previous.version + 1, published: new Date().toISOString() };
        db.prepare('INSERT INTO revisions VALUES (?, ?, ?)').run(id, next.version, JSON.stringify(next));
        return next;
      });
    },
    report(course, kind, detail, source = '') {
      db.prepare('INSERT OR IGNORE INTO reports (id, course, version, kind, detail, source, created, stage, assignment) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(randomUUID(), course.id, course.version, kind, detail, source, new Date().toISOString(),
          course.stageId ?? 'stage-1', course.assignmentId ?? 'assignment-1');
    },
    reports: (course) => db.prepare('SELECT * FROM reports WHERE course = ? ORDER BY resolved, created DESC').all(course),
    createJob(course, theme, mode, plan, owner, { quota, model } = {}) {
      const job = { id: randomUUID(), course: course.id, version: course.version, theme, mode, ...plan,
        owner, model, stageId: course.stageId, assignmentId: course.assignmentId,
        status: 'queued', created: Date.now(), elapsed: 0, usage: 0 };
      return transaction(db, () => {
        if (quota && !reserve(quota, plan.items.length)) return null;
        db.prepare('INSERT INTO jobs VALUES (?, ?, ?, ?, ?)').run(job.id, job.course, job.version, job.status, JSON.stringify(job));
        return job;
      });
    },
    queueRetry(id, owner, quota) {
      return transaction(db, () => {
        const job = parse(jobById.get(id));
        if (!job || job.owner !== owner || job.status !== 'failed') return 'stale';
        const count = job.items.filter(item => item.status !== 'ready' && !item.task).length;
        if (quota && !reserve(quota, count)) return 'quota';
        job.status = 'queued';
        saveJob.run(job.status, JSON.stringify(job), job.id);
        return 'queued';
      });
    },
    job: (id) => parse(jobById.get(id)),
    saveJob(job) {
      saveJob.run(job.status, JSON.stringify(job), job.id);
    },
    claim(id) {
      return transaction(db, () => {
        const job = parse(jobById.get(id));
        if (!job || !['queued', 'failed'].includes(job.status)) return null;
        job.status = 'running';
        job.started = Date.now();
        saveJob.run(job.status, JSON.stringify(job), job.id);
        return job;
      });
    },
    interrupted() {
      for (const row of db.prepare("SELECT payload FROM jobs WHERE status IN ('queued', 'running', 'pending')").all()) {
        const job = parse(row);
        job.status = 'failed';
        job.error = '服务已重启，可以继续未完成的图片。';
        saveJob.run(job.status, JSON.stringify(job), job.id);
      }
    }
  };
}
