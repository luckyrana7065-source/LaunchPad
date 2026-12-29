import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEED_VERSION, feedBody, feedEtag } from './feed.ts';
import type { PublicJob } from './jobs.ts';

const job = (id: string) => ({ id, title: 'Data Analyst', company_name: 'Acme', created_at: '2027-01-10T10:00:00Z' }) as PublicJob;

test('the feed carries the newest jobs and how many are live in all, in the shape older apps read', () => {
  const body = feedBody([job('a'), job('b')], 1234, new Date('2027-01-10T12:00:00Z'));
  assert.equal(body.version, FEED_VERSION);
  assert.equal(body.version, 1, 'older apps ignore a feed whose version they do not know');
  assert.equal(body.total, 1234);
  assert.deepEqual(body.jobs.map((j) => j.id), ['a', 'b']);
  assert.equal(body.generated_at, '2027-01-10T12:00:00.000Z');
  assert.equal(body.etag, feedEtag([job('a'), job('b')], 1234));
  assert.equal(feedBody([], null).total, null);
});

test('the fingerprint changes when the jobs or the count change, and only then', () => {
  const jobs = [job('a'), job('b')];
  assert.equal(feedEtag(jobs, 10), feedEtag([job('a'), job('b')], 10));
  assert.notEqual(feedEtag(jobs, 10), feedEtag(jobs, 11), 'a job closing further down the list must reach the app');
  assert.notEqual(feedEtag(jobs, 10), feedEtag([job('a')], 10));
  assert.notEqual(feedEtag(jobs, null), feedEtag(jobs, 0));
  assert.match(feedEtag(jobs, 10), /^[A-Za-z0-9_-]{27}$/);
});
