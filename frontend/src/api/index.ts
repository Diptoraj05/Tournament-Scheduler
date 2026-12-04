import type { TournamentService } from './contracts';
import { FastApiHttpAdapter } from './httpAdapter';
import { MockPreviewAdapter } from './mockAdapter';

export type AdapterMode = 'mock-preview' | 'fastapi-bridge';

const mockAdapter = new MockPreviewAdapter();
const httpAdapter = new FastApiHttpAdapter();

export function getTournamentService(mode: AdapterMode): TournamentService {
  return mode === 'fastapi-bridge' ? httpAdapter : mockAdapter;
}

export * from './contracts';
export { FastApiHttpAdapter, MockPreviewAdapter };
