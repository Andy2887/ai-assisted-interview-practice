import type { ConnectionId, Settings } from './types';

export const CONNECTIONS: Record<ConnectionId, { label: string; kind: string; sends: string }> = {
  claude: { label: 'Claude Code', kind: 'CLI agent', sends: 'Anthropic, through your Claude Code sign-in' },
  codex: { label: 'Codex', kind: 'CLI agent', sends: 'OpenAI, through your Codex sign-in' },
  anthropic: { label: 'Anthropic API', kind: 'API key', sends: 'Anthropic, billed to your API key' },
  openai: { label: 'OpenAI API', kind: 'API key', sends: 'OpenAI, billed to your API key' },
};

export const CONNECTION_IDS = Object.keys(CONNECTIONS) as ConnectionId[];

export function readiness(id: ConnectionId, settings: Settings): string {
  if (id === 'claude' || id === 'codex') return settings.installed[id] ? 'Installed' : 'Not installed';
  const saved = id === 'anthropic' ? settings.has_anthropic_api_key : settings.has_openai_api_key;
  return saved ? 'Key saved' : 'No key';
}
