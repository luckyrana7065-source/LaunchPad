// While the AI can't be reached, people hear "busy" at once instead of after two minutes.
import { assertEquals, assertThrows } from 'jsr:@std/assert@1';
import { createBreaker } from './ai-breaker.ts';
import { HttpError } from './http.ts';

function setup() {
  let at = 0;
  const breaker = createBreaker({ failures: 3, restMs: 20_000, now: () => at });
  const refused = () => assertThrows(() => breaker.check(), HttpError);
  const fail = (times: number) => {
    for (let i = 0; i < times; i++) {
      breaker.check();
      breaker.unreachable();
    }
  };
  return { breaker, refused, fail, wait: (ms: number) => (at += ms) };
}

Deno.test('calls go through until several in a row could not reach the AI', () => {
  const { breaker, refused, fail } = setup();
  fail(2);
  breaker.check();
  breaker.unreachable();
  const err = refused();
  assertEquals([err.status, err.code, err.retryAfter], [503, 'ai_unavailable', 20]);
});

Deno.test('an answer in between starts the count again', () => {
  const { breaker, fail } = setup();
  fail(2);
  breaker.check();
  breaker.answered();
  fail(2);
  breaker.check();
});

Deno.test('after the rest a call every few seconds finds out; its answer opens it to everyone', () => {
  const { breaker, refused, fail, wait } = setup();
  fail(3);
  wait(20_000);
  breaker.check(); // goes through
  assertEquals(refused().retryAfter, 5);
  wait(5_000);
  breaker.check(); // the first one may hang: another tries
  refused();
  breaker.answered();
  breaker.check();
  breaker.check();
});

Deno.test('still down: it rests again', () => {
  const { breaker, refused, fail, wait } = setup();
  fail(3);
  wait(20_000);
  breaker.check();
  breaker.unreachable();
  assertEquals(refused().retryAfter, 20);
  wait(20_000);
  breaker.check();
});
