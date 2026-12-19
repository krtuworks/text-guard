'use strict';

/**
 * text-guard: the text Postgres cannot store, dealt with once at the edge of a service.
 *
 * A NUL character and half an emoji (a lone surrogate) are valid in JSON, in JavaScript and in a URL, but Postgres refuses them in text and jsonb
 * (22021, 22P05, 22P02). Left alone, such a text becomes an HTTP 500 that an SDK keeps and sends again for ever.
 *
 * Both are replaced with U+FFFD, never removed: removing a character could make two different texts equal (an id, a signed value), a replacement
 * keeps the length visible and matches nothing real. Only strings and object keys of a JSON body change; a signed body is verified on its raw bytes
 * before this runs, so a signature is never affected.
 */

const REPLACEMENT = '�';

/** How deep a JSON body may nest; deeper is refused rather than walked (the walk is iterative, but what stores it is not). */
const DEFAULT_MAX_DEPTH = 100;

const hasNul = (text) => text.includes('\u0000');

/** True when the text holds a NUL or a lone surrogate. */
function needsCleaning(text) {
  return hasNul(text) || !text.isWellFormed();
}

/** The text with every NUL and every lone surrogate replaced by U+FFFD. */
function cleanText(text) {
  const wellFormed = text.isWellFormed() ? text : text.toWellFormed();
  return hasNul(wellFormed) ? wellFormed.replaceAll('\u0000', REPLACEMENT) : wellFormed;
}

class JsonTooDeepError extends Error {
  constructor(maxDepth) {
    super(`JSON nests deeper than ${maxDepth} levels`);
    this.name = 'JsonTooDeepError';
    this.code = 'json_too_deep';
  }
}

/**
 * Cleans a parsed JSON value in place (strings and object keys) and returns it. Throws JsonTooDeepError when it nests deeper than `maxDepth`.
 * A key that cleans to one already there is overwritten by the later one, like a repeated key in JSON.
 */
function cleanJson(value, maxDepth = DEFAULT_MAX_DEPTH) {
  if (typeof value === 'string') return cleanText(value);
  if (value === null || typeof value !== 'object') return value;
  const stack = [[value, 1]];
  while (stack.length > 0) {
    const [node, depth] = stack.pop();
    if (depth > maxDepth) throw new JsonTooDeepError(maxDepth);
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        const item = node[i];
        if (typeof item === 'string') {
          if (needsCleaning(item)) node[i] = cleanText(item);
        } else if (item !== null && typeof item === 'object') stack.push([item, depth + 1]);
      }
      continue;
    }
    for (const key of Object.keys(node)) {
      const item = node[key];
      let target = key;
      if (needsCleaning(key)) {
        delete node[key];
        target = cleanText(key);
      }
      if (typeof item === 'string') node[target] = needsCleaning(item) ? cleanText(item) : item;
      else {
        node[target] = item;
        if (item !== null && typeof item === 'object') stack.push([item, depth + 1]);
      }
    }
  }
  return value;
}

/** True when a request address (the raw path and query as sent) carries a percent-encoded NUL, which no route has a use for. */
function urlHasNul(url) {
  return /%00/i.test(url);
}

/** True when any value of a parsed query (strings, arrays, nested objects) or any key holds a NUL or a lone surrogate. */
function queryNeedsCleaning(query) {
  const stack = [query];
  while (stack.length > 0) {
    const node = stack.pop();
    if (typeof node === 'string') {
      if (needsCleaning(node)) return true;
    } else if (node !== null && typeof node === 'object') {
      for (const key of Object.keys(node)) {
        if (needsCleaning(key)) return true;
        stack.push(node[key]);
      }
    }
  }
  return false;
}

module.exports = { REPLACEMENT, DEFAULT_MAX_DEPTH, JsonTooDeepError, needsCleaning, cleanText, cleanJson, urlHasNul, queryNeedsCleaning };
