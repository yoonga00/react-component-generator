import { stripCodeFences, ensureRenderCall } from './generator';
import { withModelFallback } from './fallback';
import type { GenerationEvent, Provider } from '../src/types';
import { readSseData } from '../src/utils/sse';

// 우선순위 순서. 앞 모델이 실패하면 다음 모델로 폴백한다.
const GOOGLE_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash'];

const SYSTEM_PROMPT = `You are a React component generator. Generate a single React component based on the user's description.

Rules:
- Use inline styles only (no CSS imports, no CSS modules)
- Do NOT use import statements — React is already available in scope as a global
- Define the component as a function, then call render(<ComponentName />) at the end
- Make the component visually appealing with proper styling
- Use React hooks if needed (e.g., React.useState, React.useEffect)
- The component must be completely self-contained
- Respond with ONLY the code block — no explanations, no markdown fences
- Use descriptive variable names and clean formatting
- For colors, prefer modern palettes (gradients, shadows, etc.)
- Ensure the component is interactive where appropriate (hover states, click handlers, etc.)
- Do NOT use TypeScript syntax — no type annotations, no interfaces, no generics, no "as" casts. Write plain JavaScript only.

Example output format:
const GradientButton = () => {
  const [hovered, setHovered] = React.useState(false);

  return (
    <button
      style={{
        background: hovered
          ? 'linear-gradient(135deg, #667eea, #764ba2)'
          : 'linear-gradient(135deg, #764ba2, #667eea)',
        color: 'white',
        border: 'none',
        padding: '12px 24px',
        borderRadius: '8px',
        fontSize: '16px',
        cursor: 'pointer',
        transition: 'all 0.3s ease',
        transform: hovered ? 'scale(1.05)' : 'scale(1)',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      Click me
    </button>
  );
};

render(<GradientButton />);`;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const ENV_KEYS: Record<Provider, string | undefined> = {
  anthropic: process.env.ANTHROPIC_API_KEY,
  google: process.env.GOOGLE_API_KEY,
};

function resolveApiKey(provider: Provider, clientKey?: string): string | null {
  return clientKey || ENV_KEYS[provider] || null;
}

class GenerationError extends Error {
  constructor(message: string, readonly status = 500) {
    super(message);
  }
}

function providerError(provider: string, status: number) {
  if (status === 503 || status === 529) {
    return new GenerationError('API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.', 503);
  }
  if (status === 429) {
    return new GenerationError('요청이 너무 많습니다. 잠시 후 다시 시도해주세요.', 429);
  }
  return new GenerationError(`${provider} API error: ${status}`);
}

function publicError(error: unknown) {
  return error instanceof GenerationError ? error : new GenerationError('코드 생성 중 오류가 발생했습니다.');
}

const truncatedCodeMessage = '생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.';
const interruptedStreamMessage = '코드 생성이 끝나기 전에 연결이 끊겼습니다.';
type Emit = (event: GenerationEvent) => void;

async function callAnthropic(prompt: string, apiKey: string, signal: AbortSignal, onText: (text: string) => void) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    signal,
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
      stream: true,
    }),
  });

  if (!response.ok) {
    throw providerError('Claude', response.status);
  }

  for await (const data of readSseData(response.body)) {
    const event = JSON.parse(data) as {
      type: string;
      content_block?: { type: string; text?: string };
      delta?: { type?: string; text?: string; stop_reason?: string };
      error?: { type: string };
    };
    if (event.type === 'error') {
      if (event.error?.type === 'overloaded_error') throw providerError('Claude', 529);
      if (event.error?.type === 'rate_limit_error') throw providerError('Claude', 429);
      throw new GenerationError('Claude가 코드 생성을 완료하지 못했습니다.');
    }
    if (event.type === 'content_block_start' && event.content_block?.type === 'text' && event.content_block.text) {
      onText(event.content_block.text);
    }
    if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta.text) {
      onText(event.delta.text);
    }
    if (event.type === 'message_delta' && event.delta?.stop_reason) {
      const reason = event.delta.stop_reason;
      if (reason === 'max_tokens') throw new GenerationError(truncatedCodeMessage);
      if (reason !== 'end_turn' && reason !== 'stop_sequence') {
        throw new GenerationError('Claude가 코드 생성을 완료하지 못했습니다.');
      }
    }
    if (event.type === 'message_stop') return;
  }
  throw new GenerationError(interruptedStreamMessage);
}

async function callGoogleModel(prompt: string, apiKey: string, model: string, signal: AbortSignal, onText: (text: string) => void) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal,
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { maxOutputTokens: 8192 },
    }),
  });

  if (!response.ok) {
    throw providerError('Gemini', response.status);
  }

  for await (const data of readSseData(response.body)) {
    const event = JSON.parse(data) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
        finishReason?: string;
      }>;
      promptFeedback?: { blockReason?: string };
    };
    const candidate = event.candidates?.[0];
    if (candidate?.finishReason === 'MAX_TOKENS') {
      throw new GenerationError(truncatedCodeMessage);
    }
    if (event.promptFeedback?.blockReason || (candidate?.finishReason && candidate.finishReason !== 'STOP')) {
      throw new GenerationError('Gemini가 코드 생성을 완료하지 못했습니다.');
    }
    for (const part of candidate?.content?.parts ?? []) {
      if (part.text && !part.thought) onText(part.text);
    }
    if (candidate?.finishReason === 'STOP') return;
  }
  throw new GenerationError(interruptedStreamMessage);
}

async function generateCode(prompt: string, apiKey: string, provider: Provider, signal: AbortSignal, emit?: Emit) {
  let hasStreamed = false;
  const collectCode = async (generate: (onText: (text: string) => void) => Promise<void>) => {
    signal.throwIfAborted();
    if (hasStreamed) emit?.({ type: 'reset' });
    hasStreamed = false;
    let text = '';
    await generate((chunk) => {
      text += chunk;
      hasStreamed = true;
      emit?.({ type: 'delta', text: chunk });
    });
    const code = stripCodeFences(text);
    if (!code) throw new GenerationError('생성된 코드가 비어 있습니다.');
    return ensureRenderCall(code);
  };

  return provider === 'google'
    ? withModelFallback(GOOGLE_MODELS, (model) =>
      collectCode((onText) => callGoogleModel(prompt, apiKey, model, signal, onText)))
    : collectCode((onText) => callAnthropic(prompt, apiKey, signal, onText));
}

function streamGeneration(prompt: string, apiKey: string, provider: Provider, requestSignal: AbortSignal) {
  const cancellation = new AbortController();
  const signal = AbortSignal.any([requestSignal, cancellation.signal]);
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit: Emit = (event) => {
        if (!signal.aborted) controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      try {
        const code = await generateCode(prompt, apiKey, provider, signal, emit);
        emit({ type: 'done', code });
      } catch (error) {
        emit({ type: 'error', message: publicError(error).message });
      } finally {
        if (!cancellation.signal.aborted) controller.close();
      }
    },
    cancel() {
      cancellation.abort();
    },
  });
  return new Response(stream, {
    headers: { ...CORS_HEADERS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
  });
}

export async function handleRequest(req: Request, server?: Bun.Server<unknown>): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: CORS_HEADERS });
  }

  const url = new URL(req.url);

  if (req.method === 'GET' && url.pathname === '/api/config') {
    return Response.json(
      {
        envKeys: {
          anthropic: !!ENV_KEYS.anthropic,
          google: !!ENV_KEYS.google,
        },
      },
      { headers: CORS_HEADERS }
    );
  }

  if (req.method === 'POST' && url.pathname === '/api/generate') {
    try {
      const { prompt, apiKey, provider = 'anthropic' } = (await req.json()) as {
        prompt: string;
        apiKey?: string;
        provider?: Provider;
      };

      const resolvedKey = resolveApiKey(provider, apiKey);

      if (!resolvedKey) {
        return Response.json(
          { error: `API key is required. Set ${provider === 'anthropic' ? 'ANTHROPIC_API_KEY' : 'GOOGLE_API_KEY'} in .env or enter it manually.` },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      if (!prompt) {
        return Response.json(
          { error: 'Prompt is required' },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      server?.timeout(req, 255);
      if (req.headers.get('Accept')?.includes('text/event-stream')) {
        return streamGeneration(prompt, resolvedKey, provider, req.signal);
      }

      const code = await generateCode(prompt, resolvedKey, provider, req.signal);

      return Response.json({ code }, { headers: CORS_HEADERS });
    } catch (err) {
      const { message, status } = publicError(err);
      return Response.json(
        { error: message },
        { status, headers: CORS_HEADERS }
      );
    }
  }

  return Response.json(
    { error: 'Not found' },
    { status: 404, headers: CORS_HEADERS }
  );
}

if (import.meta.main) {
  const server = Bun.serve({ port: 3002, fetch: handleRequest });
  console.log(`API server running at http://localhost:${server.port}`);
}
