import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

const generatedLabel = '테스트 미리보기';

function mockApi() {
  return vi.fn(async (url: string) => {
    if (url === '/api/config') {
      return Response.json({ envKeys: { anthropic: true, google: true } });
    }
    if (url === '/api/generate') {
      return Response.json({ code: `render(<div>${generatedLabel}</div>);` });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
}

async function generate(user: ReturnType<typeof userEvent.setup>, prompt: string) {
  const input = screen.getByRole('textbox', { name: '제작 주문서' });
  await user.click(input);
  await user.paste(prompt);
  await user.click(screen.getByRole('button', { name: '컴포넌트 생성' }));
  await screen.findByText(generatedLabel);
}

describe('App state after reload', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    });
    vi.stubGlobal('fetch', mockApi());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('선택한 제공업체를 복원한다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.selectOptions(screen.getByRole('combobox', { name: '제공업체' }), 'anthropic');

    unmount();
    render(<App />);

    expect(screen.getByRole('combobox', { name: '제공업체' })).toHaveValue('anthropic');
  });

  it('제공업체별로 입력한 API 키를 복원한다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    const provider = screen.getByRole('combobox', { name: '제공업체' });
    await user.type(screen.getByLabelText('API 키'), 'google-test');
    await user.selectOptions(provider, 'anthropic');
    await user.type(screen.getByLabelText('API 키'), 'anthropic-test');

    unmount();
    render(<App />);
    const apiKey = screen.getByLabelText('API 키');
    expect(apiKey).toHaveValue('anthropic-test');
    expect(apiKey).toHaveAttribute('type', 'password');
    await user.selectOptions(screen.getByRole('combobox', { name: '제공업체' }), 'google');
    expect(apiKey).toHaveValue('google-test');
  });

  it('히스토리를 복원하고 선택한 프롬프트를 주문서에 다시 채운다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await generate(user, '저장할 프롬프트');

    unmount();
    render(<App />);

    await user.click(screen.getByText('프롬프트 히스토리'));
    const history = screen.getByRole('list', { name: '이전 프롬프트' });
    await user.click(within(history).getByRole('button', { name: '저장할 프롬프트' }));
    expect(screen.getByRole('textbox', { name: '제작 주문서' })).toHaveValue('저장할 프롬프트');
  });

  it('생성된 컴포넌트와 코드를 복원한다', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await generate(user, '복원할 컴포넌트');

    unmount();
    render(<App />);

    expect(await screen.findByText(generatedLabel)).toBeVisible();
    await user.click(screen.getByRole('button', { name: '코드' }));
    expect(screen.getByLabelText('React 코드')).toHaveTextContent(`render(<div>${generatedLabel}</div>);`);
  });

  it('전체 삭제 후 다시 열어도 삭제한 컴포넌트가 돌아오지 않는다', async () => {
    const user = userEvent.setup();
    const first = render(<App />);
    await generate(user, '삭제할 컴포넌트');
    first.unmount();

    const second = render(<App />);
    await user.click(screen.getByRole('button', { name: '전체 삭제' }));
    second.unmount();

    render(<App />);
    expect(screen.queryByRole('button', { name: '전체 삭제' })).not.toBeInTheDocument();
  });
});
