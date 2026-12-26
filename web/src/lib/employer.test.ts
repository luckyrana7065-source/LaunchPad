import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type JobLink, linkState, parseLinks } from './employer.ts';

test('pasted links: one per line or space, https added, fragments and repeats dropped', () => {
  const { links, rejected } = parseLinks(`https://acme.com/careers/1#apply
  acme.com/careers/2
  http://acme.com/careers/3, https://acme.com/careers/1
  not-a-link`);
  assert.deepEqual(links, ['https://acme.com/careers/1', 'https://acme.com/careers/2', 'https://acme.com/careers/3']);
  assert.deepEqual(rejected, ['not-a-link']);
});

const link = (over: Partial<JobLink>): JobLink => ({ id: 'l', url: 'https://a.com/j', status: 'done', error: null, hasText: false, createdAt: '', processedAt: null, job: null, ...over });

test('where each link is, in one word', () => {
  assert.equal(linkState(link({ status: 'waiting' })), 'waiting');
  assert.equal(linkState(link({ status: 'processing' })), 'reading');
  assert.equal(linkState(link({ status: 'failed', error: 'blocked' })), 'needs_attention');
  assert.equal(linkState(link({ status: 'failed', error: 'expired' })), 'closed');
  assert.equal(linkState(link({ job: { id: 'j', title: 't', status: 'active', location: null } })), 'live');
  assert.equal(linkState(link({ job: { id: 'j', title: 't', status: 'pending_review', location: null } })), 'in_review');
  assert.equal(linkState(link({ job: { id: 'j', title: 't', status: 'closed', location: null } })), 'closed');
});
