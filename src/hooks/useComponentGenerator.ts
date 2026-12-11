import { useState, useCallback } from 'react';
import type { GeneratedComponent, GenerationEvent, Provider } from '../types';
import { readSseData } from '../utils/sse';
import { restoreComponents } from '../utils/workspaceStorage';
import { useLocalStorage } from './useLocalStorage';

interface UseComponentGeneratorReturn {
  components: GeneratedComponent[];
  pendingComponent: GeneratedComponent | null;
  isLoading: boolean;
  error: string | null;
  generate: (prompt: string, apiKey: string | undefined, provider: Provider) => Promise<void>;
  removeComponent: (id: string) => void;
  clearAll: () => void;
}

export function useComponentGenerator(): UseComponentGeneratorReturn {
  const [components, setComponents] = useLocalStorage('components', [], restoreComponents);
  const [pendingComponent, setPendingComponent] = useState<GeneratedComponent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async (prompt: string, apiKey: string | undefined, provider: Provider) => {
    const component = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      prompt,
      code: '',
      createdAt: new Date(),
    };
    setPendingComponent(component);
    setError(null);

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
        body: JSON.stringify({ prompt, ...(apiKey && { apiKey }), provider }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to generate component');
      }

      for await (const data of readSseData(res.body)) {
        const event = JSON.parse(data) as GenerationEvent;
        if (event.type === 'delta') {
          setPendingComponent((prev) => prev && { ...prev, code: prev.code + event.text });
        } else if (event.type === 'reset') {
          setPendingComponent(component);
        } else if (event.type === 'error') {
          throw new Error(event.message);
        } else if (event.type === 'done') {
          setComponents((prev) => [{ ...component, code: event.code, createdAt: new Date() }, ...prev]);
          return;
        }
      }
      throw new Error('코드 생성이 끝나기 전에 연결이 끊겼습니다.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
    } finally {
      setPendingComponent(null);
    }
  }, [setComponents]);

  const removeComponent = useCallback((id: string) => {
    setComponents((prev) => prev.filter((c) => c.id !== id));
  }, [setComponents]);

  const clearAll = useCallback(() => {
    setComponents([]);
  }, [setComponents]);

  return { components, pendingComponent, isLoading: pendingComponent !== null, error, generate, removeComponent, clearAll };
}
