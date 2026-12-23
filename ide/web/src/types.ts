export type ConnectionId = 'claude' | 'codex' | 'anthropic' | 'openai';

export type Mode = 'guarded' | 'open';

/** A change the assistant proposes; nothing is written until it is applied. */
export interface Edit { path: string; before: string; after: string; created: boolean }

export interface LastRun { passed: number; total: number; ok: boolean; at: number }

export interface Score { passed: number; total: number; ok: boolean; at: number }

export interface Submission extends Score {
  seconds_used: number | null;
  tests: Pick<TestCase, 'id' | 'name' | 'group' | 'status'>[];
  changes: { path: string; created: boolean; added: number; removed: number }[];
  questions: { at: number; mode: Mode; question: string; proposed: string[] }[];
}

export interface ProblemSummary {
  id: string;
  title: string;
  summary: string;
  type: string;
  difficulty: string;
  minutes: number;
  last_run: LastRun | null;
  started_at: number | null;
  untimed: boolean;
  mode: Mode;
  submitted: Score | null;
}

export interface FileEntry { path: string; locked: boolean; changed: boolean; created: boolean }

export interface Problem extends ProblemSummary {
  last_result: RunResult | null;
  submission: Submission | null;
  statement: string;
  files: FileEntry[];
}

export type TestStatus = 'passed' | 'failed' | 'error' | 'load_error' | 'skipped';

export interface TestCase {
  id: string;
  name: string;
  group: string;
  status: TestStatus;
  output: string;
  seconds: number;
}

export interface RunResult {
  tests: TestCase[];
  passed: number;
  total: number;
  seconds: number;
  timed_out: boolean;
  console: string;
  ok: boolean;
  at: number;
  cancelled?: boolean;
  partial?: boolean;
}

export interface Match { path: string; line: number; text: string }

export interface Settings {
  connection: ConnectionId;
  models: Record<string, string>;
  has_anthropic_api_key: boolean;
  has_openai_api_key: boolean;
  installed: { claude: boolean; codex: boolean };
  data_dir: string;
}

export type SettingsChange = Partial<{
  connection: ConnectionId;
  models: Record<string, string>;
  anthropic_api_key: string;
  openai_api_key: string;
}>;

export interface ToolStep { type: 'tool'; tool: string; target: string }

export type ChatEvent =
  | ToolStep
  | { type: 'reply'; text: string; edits?: Edit[] }
  | { type: 'error'; message: string };

export interface Message { role: 'user' | 'assistant'; content: string; error?: boolean; edits?: Edit[] }
