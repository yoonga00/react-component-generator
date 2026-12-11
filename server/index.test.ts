import { afterEach, expect, it, vi } from 'vitest';
import * as server from './index';

function requestGeneration(provider: 'google' | 'anthropic') {
  return server.handleRequest(new Request('http://localhost/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify({ provider, apiKey: 'test-key', prompt: '인사 버튼' }),
  }));
}

afterEach(() => vi.unstubAllGlobals());

it('Gemini가 응답하는 동안 코드 조각을 보내고 마지막에 정리된 코드를 보낸다', async () => {
  const upstream = new TransformStream<Uint8Array>();
  const writer = upstream.writable.getWriter();
  const fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) => String(input).includes(':streamGenerateContent')
    ? new Response(upstream.readable)
    : Response.json({ candidates: [] }));
  vi.stubGlobal('fetch', fetchMock);

  const response = await requestGeneration('google');
  expect(response.headers.get('content-type')).toContain('text/event-stream');
  expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining(':streamGenerateContent?alt=sse'), expect.anything());
  const reader = response.body!.getReader();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const raw = '```jsx\nconst Greeting = () => <button>안녕</button>;\n```';

  await writer.write(encoder.encode(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: raw }] } }] })}\n\n`));
  expect(decoder.decode((await reader.read()).value)).toBe(`data: ${JSON.stringify({ type: 'delta', text: raw })}\n\n`);

  await writer.write(encoder.encode('data: {"candidates":[{"finishReason":"STOP"}]}\n\n'));
  const code = 'const Greeting = () => <button>안녕</button>;\n\nrender(<Greeting />);';
  expect(decoder.decode((await reader.read()).value)).toBe(`data: ${JSON.stringify({ type: 'done', code })}\n\n`);
  expect((await reader.read()).done).toBe(true);
});

it('Claude의 텍스트 델타를 실시간으로 보내고 종료 이벤트에서 결과를 확정한다', async () => {
  const upstream = new TransformStream<Uint8Array>();
  const writer = upstream.writable.getWriter();
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(upstream.readable));
  vi.stubGlobal('fetch', fetchMock);

  const response = await requestGeneration('anthropic');
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ stream: true });
  const reader = response.body!.getReader();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const text = 'const Greeting = () => <button>안녕</button>;';

  await writer.write(encoder.encode(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text } })}\n\n`));
  expect(decoder.decode((await reader.read()).value)).toBe(`data: ${JSON.stringify({ type: 'delta', text })}\n\n`);

  await writer.write(encoder.encode('event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n'));
  const code = `${text}\n\nrender(<Greeting />);`;
  expect(decoder.decode((await reader.read()).value)).toBe(`data: ${JSON.stringify({ type: 'done', code })}\n\n`);
  expect((await reader.read()).done).toBe(true);
});

it('Gemini 응답이 잘리면 다음 모델의 코드 앞에서 기존 조각을 초기화한다', async () => {
  const oldText = 'const Broken = () =>';
  const newText = 'const Greeting = () => <button>안녕</button>;';
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: oldText }] } }] })}\n\ndata: {"candidates":[{"finishReason":"MAX_TOKENS"}]}\n\n`))
    .mockResolvedValueOnce(new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: newText }] }, finishReason: 'STOP' }] })}\n\n`));
  vi.stubGlobal('fetch', fetchMock);

  const response = await requestGeneration('google');
  const events = (await response.text()).trim().split('\n\n').map((frame) => JSON.parse(frame.slice(6)));
  expect(events).toEqual([
    { type: 'delta', text: oldText },
    { type: 'reset' },
    { type: 'delta', text: newText },
    { type: 'done', code: `${newText}\n\nrender(<Greeting />);` },
  ]);
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    expect.stringContaining('/gemini-3.1-flash-lite:'),
    expect.stringContaining('/gemini-3.5-flash:'),
  ]);
});

it('코드가 비어 있는 응답은 완료로 처리하지 않는다', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response(
    'data: {"type":"message_stop"}\n\n',
  )));

  const response = await requestGeneration('anthropic');
  expect(await response.text()).toBe('data: {"type":"error","message":"생성된 코드가 비어 있습니다."}\n\n');
});
