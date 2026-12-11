export type Provider = 'anthropic' | 'google';

export type GenerationEvent =
  | { type: 'delta'; text: string }
  | { type: 'reset' }
  | { type: 'done'; code: string }
  | { type: 'error'; message: string };

export interface GeneratedComponent {
  id: string;
  prompt: string;
  code: string;
  createdAt: Date;
}
