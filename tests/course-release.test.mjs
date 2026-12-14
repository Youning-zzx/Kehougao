import assert from 'node:assert/strict';
import test from 'node:test';
import { makeStore } from '../lib/store.mjs';

test('release replacement keeps assignment access and bytes together, scoped to the course revision', () => {
  const db = makeStore(':memory:');
  try {
    const course = db.current('layout-design');
    const makeRelease = (version, access, content) => ({
      metadata: { version, assignments: [{ id: 'example', stage: 'stage-1', assignment: 'assignment-1', access, name: 'example.txt' }] },
      markdown: content,
      zip: Buffer.from(content),
      files: new Map([['example', Buffer.from(content)]]),
    });
    db.publishRelease(course, makeRelease(1, 'public', 'public'));
    const download = (revision, assignment = 'assignment-1') =>
      db.releaseDownload(revision, 'example', 'stage-1', assignment);
    assert.equal(Buffer.from(download(course).content).toString(), 'public');
    assert.equal(download(course, 'assignment-2'), undefined);
    db.publishRelease(course, makeRelease(2, 'unlocked', 'private'));
    assert.equal(download(course), undefined);
    assert.equal(db.releaseSkill(course, 'markdown').version, 2);
    assert.throws(() => db.publishRelease(course, makeRelease(1, 'public', 'old version')), /版本/);
    const revised = db.publish(course.id, { description: '更新后的课时说明' }, course.version);
    assert.equal(db.releaseMetadata(revised), null);
    assert.equal(download(revised), undefined);
    assert.throws(() => db.publishRelease(course, makeRelease(3, 'public', 'stale revision')), /课程资料版本/);
  } finally {
    db.close();
  }
});
