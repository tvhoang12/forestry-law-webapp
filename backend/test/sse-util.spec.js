const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createSseParser, formatSse } = require('../dist/common/utils/sse.util');

describe('createSseParser', () => {
  it('ghép sự kiện bị cắt giữa các chunk và bỏ qua dòng ping', () => {
    const events = [];
    const parser = createSseParser((e) => events.push(e));
    const raw = formatSse('token', { text: 'Điều 5' }) + ': ping\n\n' + formatSse('done', { answer: 'x' });
    for (let i = 0; i < raw.length; i += 7) parser.feed(raw.slice(i, i + 7));
    parser.end();
    assert.deepEqual(events, [
      { event: 'token', data: { text: 'Điều 5' } },
      { event: 'done', data: { answer: 'x' } },
    ]);
  });

  it('chấp nhận CRLF', () => {
    const events = [];
    const parser = createSseParser((e) => events.push(e));
    parser.feed('event: status\r\ndata: {"stage":"routing"}\r\n\r\n');
    assert.deepEqual(events, [{ event: 'status', data: { stage: 'routing' } }]);
  });
});
