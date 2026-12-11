import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { GenerationEvent } from './types';
import App from './App';

afterEach(() => vi.unstubAllGlobals());

const encoder = new TextEncoder();
const frame = (event: GenerationEvent) => `data: ${JSON.stringify(event)}\r\n\r\n`;

async function startGeneration(body: ReadableStream<Uint8Array>) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => input === '/api/config'
    ? Response.json({ envKeys: { google: true, anthropic: false } })
    : new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }));
  vi.stubGlobal('fetch', fetchMock);

  const user = userEvent.setup();
  render(<App />);
  await screen.findByText('다른 키를 쓰려면 직접 입력하세요.');
  await user.type(screen.getByRole('textbox'), '인사 버튼');
  await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
}

it('요청 직후 코드 탭을 열고 스트리밍이 끝나면 컴포넌트를 미리 본다', async () => {
  const stream = new TransformStream<Uint8Array>();
  const writer = stream.writable.getWriter();
  await startGeneration(stream.readable);

  expect(screen.getByRole('button', { name: '코드' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: '미리보기' })).toBeDisabled();

  const start = 'const Greeting = () => <button>안녕';
  const delta = frame({ type: 'delta', text: start });
  const bytes = encoder.encode(delta);
  const split = encoder.encode(delta.slice(0, delta.indexOf('안'))).length + 1;
  await act(async () => {
    await writer.write(bytes.slice(0, split));
    await writer.write(bytes.slice(split));
  });
  expect(screen.getByLabelText('React 코드')).toHaveTextContent(start);
  expect(screen.queryByRole('button', { name: '안녕하세요' })).toBeNull();

  const code = `${start}하세요</button>;\nrender(<Greeting />);`;
  await act(async () => {
    await writer.write(encoder.encode(frame({ type: 'done', code })));
    await writer.close();
  });

  expect(await screen.findByRole('button', { name: '안녕하세요' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '미리보기' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByLabelText('React 코드')).toBeNull();
});

it('다른 모델로 재시도하면 생성 중인 코드에서 이전 모델의 조각을 지운다', async () => {
  const stream = new TransformStream<Uint8Array>();
  const writer = stream.writable.getWriter();
  await startGeneration(stream.readable);

  await act(() => writer.write(encoder.encode(frame({ type: 'delta', text: '이전 코드' }))));
  expect(screen.getByLabelText('React 코드')).toHaveTextContent('이전 코드');

  const retry = frame({ type: 'reset' }) + frame({ type: 'delta', text: '새 코드' });
  await act(() => writer.write(encoder.encode(retry)));
  expect(screen.getByLabelText('React 코드')).toHaveTextContent(/^새 코드$/);
  await act(() => writer.close());
});

it('생성 실패 메시지를 표시하고 미완성 결과를 미리보기에 열지 않는다', async () => {
  const stream = new TransformStream<Uint8Array>();
  const writer = stream.writable.getWriter();
  await startGeneration(stream.readable);

  const message = '생성된 코드가 너무 길어 잘렸습니다.';
  await act(async () => {
    await writer.write(encoder.encode(frame({ type: 'delta', text: 'const Broken = () =>' })));
    await writer.write(encoder.encode(frame({ type: 'error', message })));
    await writer.close();
  });

  expect(screen.getByRole('alert')).toHaveTextContent(message);
  expect(screen.queryByRole('button', { name: '미리보기' })).toBeNull();
  expect(screen.getByRole('button', { name: '컴포넌트 생성' })).toBeEnabled();
});
