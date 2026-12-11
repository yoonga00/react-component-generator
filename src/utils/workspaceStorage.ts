import type { GeneratedComponent, Provider } from '../types';

interface Settings {
  provider: Provider;
  apiKeys: Record<Provider, string>;
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'google',
  apiKeys: { anthropic: '', google: '' },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function restoreSettings(value: unknown): Settings {
  if (!isRecord(value)) return DEFAULT_SETTINGS;
  const keys = isRecord(value.apiKeys) ? value.apiKeys : {};

  return {
    provider: value.provider === 'anthropic' ? 'anthropic' : DEFAULT_SETTINGS.provider,
    apiKeys: {
      anthropic: typeof keys.anthropic === 'string' ? keys.anthropic : '',
      google: typeof keys.google === 'string' ? keys.google : '',
    },
  };
}

export function restorePromptHistory(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((prompt): prompt is string => typeof prompt === 'string' && !!prompt.trim());
}

export function restoreComponents(value: unknown): GeneratedComponent[] {
  if (!Array.isArray(value)) return [];

  const components: GeneratedComponent[] = [];
  for (const component of value) {
    if (!isRecord(component)) continue;
    const { id, prompt, code, createdAt } = component;
    if (typeof id !== 'string' || typeof prompt !== 'string' ||
      typeof code !== 'string' || typeof createdAt !== 'string') continue;

    const date = new Date(createdAt);
    if (!Number.isNaN(date.getTime())) {
      components.push({ id, prompt, code, createdAt: date });
    }
  }
  return components;
}
