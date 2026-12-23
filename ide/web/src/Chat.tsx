import { memo, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowUp, Square, Trash2 } from 'lucide-react';
import { api, messageOf } from './api';
import { CONNECTIONS, CONNECTION_IDS, readiness } from './connections';
import { focusSoon } from './focusSoon';
import { locate, type Location } from './links';
import type { ConnectionId, Edit, FileEntry, Message, Mode, Settings, SettingsChange, ToolStep } from './types';

const GROUPS: [string, ConnectionId[]][] = [
  ['Installed agent', ['claude', 'codex']],
  ['API key', ['anthropic', 'openai']],
];

/** One quiet line for what is happening now, not a growing log. */
function status(step: ToolStep | undefined) {
  if (!step) return 'Thinking';
  return `Reading ${step.target.split('/').pop() || 'the project'}`;
}

interface Props {
  problemId: string;
  openFile: string;
  files: FileEntry[];
  settings: Settings;
  focusToken: number;
  update: (changes: SettingsChange) => unknown;
  onJump: (to: Location) => void;
  onSettings: () => void;
  mode: Mode;
  onMode: (mode: Mode) => void;
  onReview: (edit: Edit) => void;
}

function Chat({ problemId, openFile, files, settings, focusToken, update, onJump, onSettings, mode, onMode, onReview }: Props) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [steps, setSteps] = useState<ToolStep[] | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [models, setModels] = useState<{ models: string[]; error?: string }>({ models: [] });
  const abort = useRef<AbortController | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);
  const { connection } = settings;
  const model = settings.models[connection] ?? '';
  const busy = steps !== null;

  useEffect(() => {
    api.chatHistory(problemId).then(
      (data) => setMessages(data.messages),
      (e) => setMessages([{ role: 'assistant', content: `Could not load the earlier chat. ${messageOf(e)}`, error: true }]),
    );
  }, [problemId]);
  // Braces matter: newer browsers return a Promise from scrollTo, and an effect must not.
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, steps]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (focusToken) return focusSoon(() => input.current);
  }, [focusToken]);
  useEffect(() => {
    let live = true;
    setModels({ models: [] });
    api.models(connection).then(
      (data) => { if (live) setModels(data); },
      (e) => { if (live) setModels({ models: [], error: messageOf(e) }); },
    );
    return () => { live = false; };
  }, [connection, settings.has_anthropic_api_key, settings.has_openai_api_key]);

  // A file reference in a reply opens that line.
  const components = useMemo<Components>(() => ({
    code: ({ children, className }) => {
      const to = typeof children === 'string' && !className ? locate(children, files) : null;
      return to
        ? <button className="code-link" onClick={() => onJump(to)} title="Open in editor"><code>{children}</code></button>
        : <code className={className}>{children}</code>;
    },
  }), [files, onJump]);

  const isCli = connection === 'claude' || connection === 'codex';
  const ready = readiness(connection, settings);
  const blocked = models.error
    ?? (ready.startsWith('No') ? `${ready}.` : !isCli && !model ? 'Pick a model to send.' : '');

  const thread = useMemo(() => messages.map((m, i) =>
    m.role === 'user' ? <p key={i} className="msg from-user">{m.content}</p>
      : m.error ? <p key={i} className="msg error-text">{m.content}</p>
      : (
        <div key={i} className="msg prose">
          <Markdown remarkPlugins={[remarkGfm]} components={components}>{m.content}</Markdown>
          {m.edits?.map((edit) => (
            <button key={edit.path} className="proposal" onClick={() => onReview(edit)}>
              <code>{edit.path.split('/').pop()}</code>
              <span>{edit.created ? 'New file' : 'Proposed change'}</span>
              <span className="proposal-go">Review</span>
            </button>
          ))}
        </div>
      ),
  ), [messages, components, onReview]);

  const fileName = openFile.split('/').pop() ?? '';
  const examples = mode === 'open'
    ? ['Make a plan for the failing tests', ...(fileName ? [`Review ${fileName}`] : [])]
    : [...(fileName ? [`What does ${fileName} do?`] : []), 'What do the tests set up?'];

  async function send(event?: FormEvent) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || busy || blocked) return;
    setMessages((old) => [...old, { role: 'user', content }]);
    setDraft('');
    setSteps([]);
    const controller = new AbortController();
    abort.current = controller;
    const add = (message: Omit<Message, 'role'>) => setMessages((old) => [...old, { role: 'assistant', ...message }]);
    const failed = (reason: string) => {
      add({ content: reason, error: true });
      setDraft((current) => current || content); // so trying again is one keystroke
    };
    try {
      await api.chat(
        problemId,
        { connection, model, message: content, open_file: openFile },
        (e) => {
          if (e.type === 'tool') setSteps((old) => [...(old ?? []), e]);
          else if (e.type === 'reply') add({ content: e.text, edits: e.edits });
          else failed(e.message);
        },
        controller.signal,
      );
    } catch (e) {
      if (controller.signal.aborted) failed('Stopped. Your question is back in the box.');
      else failed(messageOf(e));
    } finally {
      setSteps(null);
    }
  }

  function answer() {
    setConfirming(false);
    window.setTimeout(() => (clearButton.current?.disabled ? input.current : clearButton.current)?.focus(), 30);
  }

  function clear() {
    answer();
    api.clearChat(problemId).then(() => setMessages([]), (e) => {
      setMessages((old) => [...old, { role: 'assistant', content: messageOf(e), error: true }]);
    });
  }

  return (
    <div className="chat">
      <div className="pane-head">
        <h2>Assistant</h2>
        <div className="mode" role="group" aria-label="Assistant mode">
          {(['guarded', 'open'] as const).map((value) => (
            <button key={value} aria-pressed={mode === value} disabled={busy} onClick={() => onMode(value)}
              title={value === 'open' ? 'Can write code for you to review' : 'Follows the repo’s interview rules'}>
              {value === 'open' ? 'Open' : 'Interview'}
            </button>
          ))}
        </div>
        {confirming ? (
          <span className="confirm" onKeyDown={(e) => e.key === 'Escape' && answer()}>
            Clear this chat?
            <button className="link" onClick={clear}>Clear</button>
            <button className="link" autoFocus onClick={answer}>Keep</button>
          </span>
        ) : (
          <button ref={clearButton} className="icon-btn" title="Clear chat" aria-label="Clear chat" disabled={busy || !messages.length}
            onClick={() => setConfirming(true)}>
            <Trash2 size={15} />
          </button>
        )}
      </div>
      <div className="chat-log" ref={log} role="log" aria-live="polite">
        {!messages.length && !busy && (
          <div className="chat-empty">
            <p>
              {mode === 'open'
                ? 'Sees the whole project and can propose changes. You review each one before it is applied.'
                : 'Follows the interview rules in CLAUDE.md: explains the code, won’t solve it.'}
            </p>
            {examples.map((example) => (
              <button key={example} className="example" onClick={() => { setDraft(example); input.current?.focus(); }}>
                {example}
              </button>
            ))}
          </div>
        )}
        {thread}
        {steps && <p className="msg working pulse">{status(steps[steps.length - 1])}…</p>}
      </div>
      <div className="composer-area">
        <form className="composer" onSubmit={send}>
          <textarea
            ref={input} rows={2} value={draft} aria-label="Message" placeholder={fileName ? `Ask about ${fileName}` : 'Ask about the code'}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // ⌘ Return belongs to Run tests, here as everywhere.
              if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.nativeEvent.isComposing) send(e);
            }}
          />
          <div className="composer-row">
            <select aria-label="Connection" value={connection} disabled={busy}
              onChange={(e) => update({ connection: e.target.value as ConnectionId })}>
              {GROUPS.map(([label, ids]) => (
                <optgroup key={label} label={label}>
                  {CONNECTION_IDS.filter((id) => ids.includes(id)).map((id) => (
                    <option key={id} value={id}>{CONNECTIONS[id].label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <select aria-label="Model" value={model} disabled={busy}
              onChange={(e) => update({ models: { [connection]: e.target.value } })}>
              <option value="">{isCli ? 'Default' : 'Pick a model'}</option>
              {[...new Set([...(model ? [model] : []), ...models.models])].map((m) => (
                <option key={m} value={m}>{m.split('/').pop()}</option>
              ))}
            </select>
            {busy ? (
              <button type="button" className="send" aria-label="Stop" title="Stop" onClick={() => abort.current?.abort()}>
                <Square size={12} />
              </button>
            ) : (
              <button className="send" aria-label="Send" disabled={!!blocked || !draft.trim()}><ArrowUp size={16} /></button>
            )}
          </div>
        </form>
        <p className="error-text small" role="status">
          {blocked} {blocked && <button type="button" className="link" onClick={onSettings}>Open Settings</button>}
        </p>
      </div>
    </div>
  );
}

export default memo(Chat);
