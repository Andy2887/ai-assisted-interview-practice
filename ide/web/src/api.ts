import type {
  ChatEvent, ConnectionId, FileEntry, Match, Message, Mode, Problem, ProblemSummary, RunResult, Settings, SettingsChange,
} from './types';

const OFFLINE = 'Cannot reach the local server. Restart it with npm run dev.';
const headers = { 'X-IDE': '1', 'Content-Type': 'application/json' };

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error(OFFLINE);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.detail === 'string' ? data.detail : `Request failed (${response.status}).`);
  }
  return data as T;
}

const problem = (id: string) => `/api/problems/${id}`;
const file = (id: string, path: string) => `${problem(id)}/file?path=${encodeURIComponent(path)}`;

export interface ChatRequest { connection: ConnectionId; model: string; message: string; open_file: string }

export const api = {
  problems: () => request<ProblemSummary[]>('GET', '/api/problems'),
  open: (id: string) => request<Problem>('GET', problem(id)),
  start: (id: string, timed: boolean) => request<Problem>('POST', `${problem(id)}/start`, { timed }),
  submit: (id: string) => request<Problem>('POST', `${problem(id)}/submit`),
  cancelRun: (id: string) => request<object>('POST', `${problem(id)}/run/cancel`),
  reset: (id: string) => request<Problem>('POST', `${problem(id)}/reset`),
  readFile: (id: string, path: string) => request<{ content: string }>('GET', file(id, path)),
  writeFile: (id: string, path: string, content: string) =>
    request<{ files: FileEntry[] }>('PUT', file(id, path), { content }),
  createFile: (id: string, path: string) => request<{ files: FileEntry[] }>('POST', file(id, path)),
  setMode: (id: string, mode: Mode) => request<{ mode: Mode }>('PUT', `${problem(id)}/mode`, { mode }),
  notes: (id: string) => request<{ content: string }>('GET', `${problem(id)}/notes`),
  saveNotes: (id: string, content: string) => request<object>('PUT', `${problem(id)}/notes`, { content }),
  revert: (id: string, path: string) =>
    request<{ files: FileEntry[] }>('POST', `${problem(id)}/revert?path=${encodeURIComponent(path)}`),
  run: (id: string) => request<RunResult>('POST', `${problem(id)}/run`),
  runOutput: (id: string) => request<{ console: string }>('GET', `${problem(id)}/run/output`),
  search: (id: string, q: string) =>
    request<{ matches: Match[] }>('GET', `${problem(id)}/search?q=${encodeURIComponent(q)}`),
  chatHistory: (id: string) => request<{ messages: Message[] }>('GET', `${problem(id)}/chat`),
  clearChat: (id: string) => request<{ messages: Message[] }>('DELETE', `${problem(id)}/chat`),
  settings: () => request<Settings>('GET', '/api/settings'),
  saveSettings: (changes: SettingsChange) => request<Settings>('PUT', '/api/settings', changes),
  models: (connection: ConnectionId) =>
    request<{ models: string[]; error?: string }>('GET', `/api/models?connection=${connection}`),

  // Newline-delimited JSON: tool activity first, then one reply or error.
  async chat(id: string, body: ChatRequest, onEvent: (event: ChatEvent) => void, signal: AbortSignal) {
    const response = await fetch(`${problem(id)}/chat`, {
      method: 'POST', headers, body: JSON.stringify(body), signal,
    }).catch((error) => {
      throw signal.aborted ? error : new Error(OFFLINE);
    });
    if (!response.ok || !response.body) {
      const detail = (await response.json().catch(() => ({}))).detail;
      throw new Error(typeof detail === 'string' ? detail : `Request failed (${response.status}).`);
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      lines.filter(Boolean).forEach((line) => onEvent(JSON.parse(line) as ChatEvent));
    }
  },
};

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
