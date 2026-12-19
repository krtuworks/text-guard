'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanText, cleanJson, needsCleaning, JsonTooDeepError, urlHasNul, queryNeedsCleaning } = require('../index.cjs');

test('NUL and a lone surrogate become U+FFFD, a whole emoji and plain text stay', () => {
  assert.equal(cleanText('a\u0000b'), 'a�b');
  assert.equal(cleanText('x\ud83d'), 'x�');
  assert.equal(cleanText('\ude00y'), '�y');
  assert.equal(cleanText('ok \u{1F600} ünï'), 'ok \u{1F600} ünï');
  assert.equal(needsCleaning('plain'), false);
});

test('a nested body is cleaned in strings and keys, other values stay', () => {
  const body = JSON.parse('{"a\\u0000":"x\\u0000","list":["\\ud83d",1,null,{"deep":"d\\u0000"}],"n":5,"ok":true}');
  cleanJson(body);
  assert.deepEqual(body, { 'a�': 'x�', list: ['�', 1, null, { deep: 'd�' }], n: 5, ok: true });
});

test('keys that clean to the same text keep the later one, and __proto__ stays an own key', () => {
  const body = JSON.parse('{"a\\u0000":1,"a\\ud83d":2,"__proto__":{"p\\u0000":1}}');
  cleanJson(body);
  assert.equal(body['a�'], 2);
  assert.equal(Object.getPrototypeOf(body), Object.prototype);
});

test('nesting past the limit is refused, at the limit it passes', () => {
  const nest = (n) => JSON.parse('['.repeat(n) + ']'.repeat(n));
  cleanJson(nest(100));
  assert.throws(() => cleanJson(nest(101)), JsonTooDeepError);
  assert.throws(() => cleanJson(nest(50000)), JsonTooDeepError);
});

test('addresses and queries', () => {
  assert.equal(urlHasNul('/v1/x?a=%00'), true);
  assert.equal(urlHasNul('/v1/x?a=%2500'), false);
  assert.equal(queryNeedsCleaning({ a: ['ok', { b: 'x\u0000' }] }), true);
  assert.equal(queryNeedsCleaning({ a: ['ok'], b: 'fine' }), false);
});
