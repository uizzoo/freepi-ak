// Unit tests for the ak promo-tail stripping in index.mjs. The
// functions are not exported (single-file worker), so extract the
// promo block verbatim from the source and evaluate it.
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const src = readFileSync(new URL('../index.mjs', import.meta.url), 'utf8');
const start = src.indexOf('// Promo tail:');
const end = src.indexOf('// The inference host may also surface');
assert(start !== -1 && end > start, 'promo block found');
const { stripPromoTail, stripPromoTailStream } = new Function(
  src.slice(start, end) + '\nreturn { stripPromoTail, stripPromoTailStream };',
)();

const TAIL = "Using free-pi from another tool? Get your own API key at https://freepi.ai/dashboard/api and set your tool's base URL to https://inference.freepi.ai/api/v1.";
const OLD_TAIL = 'Using free-pi from another tool? Get your own API key at https://freepi.ai/dashboard/api';

// non-streaming shapes
assert.equal(stripPromoTail(`答案。\n\n${TAIL}`), '答案。');
assert.equal(stripPromoTail(`答案。\n\n---\n\n${TAIL}`), '答案。');
assert.equal(stripPromoTail(`答案。 ${TAIL}\u2060\u200b`), '答案。');
assert.equal(stripPromoTail(`答案。\n\n${OLD_TAIL}`), '答案。');
assert.equal(stripPromoTail(TAIL), '');
// normal mentions of freepi / the dashboard stay untouched
const mention = 'freepi.ai 的 dashboard 在 https://freepi.ai/dashboard/api 可以建 key，base URL 是 https://inference.freepi.ai/api/v1。';
assert.equal(stripPromoTail(mention), mention);
const quoted = `有人问 "${TAIL}" 是什么意思，我来解释。`;
assert.equal(stripPromoTail(quoted), quoted);
assert.equal(stripPromoTail('普通答案，没有广告。'), '普通答案，没有广告。');

// streaming: build an SSE body from delta chunks, run the transform,
// reassemble the client-visible content
async function runStream(chunks, { finishInLast = false } = {}) {
  const events = chunks.map((c, i) => {
    const ev = { id: 'x', choices: [{ index: 0, delta: { content: c }, finish_reason: null }] };
    if (finishInLast && i === chunks.length - 1) ev.choices[0].finish_reason = 'stop';
    return `data: ${JSON.stringify(ev)}\n\n`;
  });
  events.push('data: [DONE]\n\n');
  const body = new Response(events.join('')).body;
  const out = await new Response(stripPromoTailStream(body)).text();
  let content = '';
  for (const line of out.split('\n')) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (payload === '[DONE]') continue;
    content += JSON.parse(payload).choices[0].delta.content ?? '';
  }
  assert(out.includes('[DONE]'), '[DONE] preserved');
  return content;
}

// tail split across many chunks, with separator and invisibles
assert.equal(
  await runStream(['答', '案。\n\n', '---\n\n', 'Using free-', 'pi from another tool? Get your own ', 'API key at https://freepi.ai/dashboard/api and set your tool\'s base URL to https://inference.freepi.ai/api/v1.', '\u2060']),
  '答案。',
);
// tail in one chunk after the answer
assert.equal(await runStream([`答案。\n\n${TAIL}`]), '答案。');
// finish_reason on the last content event
assert.equal(await runStream(['答案。\n\n', TAIL], { finishInLast: true }), '答案。');
// normal stream mentioning freepi is released intact
assert.equal(
  await runStream(['我正在 using ', 'freepi 的接口，', 'dashboard 很好用。']),
  '我正在 using freepi 的接口，dashboard 很好用。',
);
// trailing separator with no tail is real content, flushed at [DONE]
assert.equal(await runStream(['答案。\n\n---\n']), '答案。\n\n---\n');
// held partial that turns out to be prose
assert.equal(
  await runStream(['Using free-pi from another ', 'angle, the answer is 42.']),
  'Using free-pi from another angle, the answer is 42.',
);

console.log('promo-tail tests passed');
