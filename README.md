# text-guard

Replaces the characters that Postgres refuses to store, in plain text and in parsed JSON.

A NUL character (`\u0000`) and half an emoji (a lone surrogate) are perfectly valid in JSON, in JavaScript strings and in a URL. Postgres rejects both in `text` and `jsonb` columns (errors 22021, 22P05 and 22P02). If you let such a value reach the database, the request fails with a 500, and a client that retries will send the same bytes again and again. This package deals with it once, at the edge of your service.

No dependencies. Node 20 or newer.

## Install

```sh
npm install github:krtuworks/text-guard
```

```js
const { cleanText, cleanJson } = require('@krtuworks/text-guard');
```

Or copy `index.cjs` into your project. Type definitions are in `index.d.cts`.

## Use

```js
cleanText('a\u0000b');          // 'a\uFFFDb'
cleanText('x\ud83d');           // 'x\uFFFD'   (lone surrogate)
cleanText('ok \u{1F600}');      // unchanged   (a whole emoji is fine)

// A parsed JSON body: strings and object keys are cleaned in place.
cleanJson({ 'k\u0000': ['x\ud83d'] });   // { 'k\uFFFD': ['x\uFFFD'] }
```

Typical place for it: right after you parse a request body.

```js
app.use(express.json());
app.use((req, res, next) => {
  try { cleanJson(req.body); next(); }
  catch (err) { if (err.code === 'json_too_deep') return res.status(400).end(); next(err); }
});
```

| Function | What it does |
|---|---|
| `cleanText(text)` | Returns the text with every NUL and every lone surrogate replaced by U+FFFD. |
| `cleanJson(value, maxDepth = 100)` | Cleans strings and keys of a parsed JSON value in place and returns it. Throws `JsonTooDeepError` (`code: 'json_too_deep'`) when it nests deeper than `maxDepth`. |
| `needsCleaning(text)` | True when the text holds a NUL or a lone surrogate. |
| `urlHasNul(url)` | True when a raw request address carries a percent-encoded NUL (`%00`). No route has a use for one, so refusing the request with a 400 is reasonable. |
| `queryNeedsCleaning(query)` | True when any key or value of a parsed query (strings, arrays, nested objects) holds a NUL or a lone surrogate. |
| `REPLACEMENT`, `DEFAULT_MAX_DEPTH`, `JsonTooDeepError` | Exported constants and error class. |

## Notes

- **Replaced, never removed.** Removing a character could make two different texts equal (an id, a signed value). The replacement keeps the length visible and matches nothing real.
- **Signed bodies.** Verify a signature on the raw bytes before you clean anything, so cleaning never changes what was signed.
- **Key collisions.** If a key cleans to a key that is already there, the later one wins, like a repeated key in JSON. `__proto__` stays an ordinary own key.
- **Depth.** The walk is iterative, so a deeply nested body cannot overflow the stack, but it is refused past `maxDepth` because whatever stores it may not cope.

## Tests

```sh
npm test
```

## License

MIT. See [LICENSE](LICENSE).
