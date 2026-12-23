import { useEffect, useState } from 'react';
import { api, messageOf } from './api';
import type { Theme } from './App';
import { CONNECTIONS, CONNECTION_IDS, readiness } from './connections';
import type { Prefs } from './prefs';
import type { Settings as SettingsData, SettingsChange } from './types';

type Update = (changes: SettingsChange) => Promise<boolean>;

interface KeyProps { name: 'anthropic_api_key' | 'openai_api_key'; label: string; saved: boolean; update: Update }

function KeyField({ name, label, saved, update }: KeyProps) {
  const [value, setValue] = useState('');
  const [removing, setRemoving] = useState(false);
  return (
    <form className="field" onSubmit={async (e) => {
      e.preventDefault();
      if (await update({ [name]: value.trim() })) setValue(''); // keep what was typed if the save failed
    }}>
      <label htmlFor={name}>{label}</label>
      <div className="field-row">
        <input id={name} type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)}
          placeholder={saved ? 'Saved. Type to replace.' : 'Paste key'} />
        <button className="btn" disabled={!value.trim()}>Save</button>
      </div>
      {saved && (removing ? (
        <span className="confirm inline" onKeyDown={(e) => e.key === 'Escape' && setRemoving(false)}>
          Remove this key?
          <button type="button" className="link" onClick={() => { setRemoving(false); update({ [name]: '' }); }}>Remove</button>
          <button type="button" className="link" autoFocus onClick={() => setRemoving(false)}>Keep</button>
        </span>
      ) : (
        <button type="button" className="link" onClick={() => setRemoving(true)}>Remove saved key</button>
      ))}
    </form>
  );
}

const SHORTCUTS = [
  ['⌘ Return', 'Run tests'], ['⌘ P', 'Open a file'], ['⌘ ⇧ F', 'Search the project'], ['⌘ S', 'Save now'],
  ['⌘ E', 'Problem'], ['⌘ B', 'Explorer'], ['⌘ J', 'Test results'], ['⌥ ⌘ B', 'Assistant'], ['⌥ W', 'Close tab'],
  ['⌃ ⇧ M', 'In the editor: Tab moves focus'],
];

export interface EditorSettings {
  prefs: Prefs;
  setPrefs: (prefs: Prefs) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

interface Props {
  settings: SettingsData;
  update: Update;
  /** Absent on the start screen, which only chooses the assistant. */
  editor?: EditorSettings;
}

export default function Settings({ settings, update, editor }: Props) {
  const [check, setCheck] = useState<{ ok?: boolean; text: string }>({ text: '' });
  const [again, setAgain] = useState(0);
  const { connection, has_anthropic_api_key: anthropic, has_openai_api_key: openai } = settings;
  const keyed = (connection === 'anthropic' && anthropic) || (connection === 'openai' && openai);
  // Listing the models is the cheapest proof that a key works.
  useEffect(() => {
    if (!keyed) return setCheck({ text: '' });
    let live = true;
    setCheck({ text: 'Checking the key…' });
    api.models(connection).then(
      (data) => {
        if (live) setCheck(data.error ? { ok: false, text: data.error } : { ok: true, text: `Connected. ${data.models.length} ${data.models.length === 1 ? 'model' : 'models'} found.` });
      },
      (e) => { if (live) setCheck({ ok: false, text: messageOf(e) }); },
    );
    return () => { live = false; };
  }, [connection, keyed, again]);
  return (
    <div className="settings">
      <div className="pane-head"><h2>Settings</h2></div>
      <div className="settings-body">
        <fieldset>
          <legend>Assistant connection</legend>
          <div className="connections">
            {CONNECTION_IDS.map((id) => {
              const on = connection === id;
              const status = readiness(id, settings);
              return (
                <div key={id} className="connection" data-on={on || undefined}>
                  <label>
                    <input type="radio" name="connection" checked={on} onChange={() => update({ connection: id })} />
                    <span className="connection-name">{CONNECTIONS[id].label}<small>{CONNECTIONS[id].kind}</small></span>
                    <span className="conn-status" data-ready={!status.startsWith('No') || undefined}>{status}</span>
                  </label>
                  {on && (
                    <div className="connection-detail">
                      {id === 'anthropic' && <KeyField name="anthropic_api_key" label="Anthropic key" saved={anthropic} update={update} />}
                      {id === 'openai' && <KeyField name="openai_api_key" label="OpenAI key" saved={openai} update={update} />}
                      <p className="small" role="status">
                        <span className={check.ok === false ? 'error-text' : check.ok ? 'tone-pass' : ''}>{check.text}</span>
                        {check.ok !== undefined && <button type="button" className="link" onClick={() => setAgain((n) => n + 1)}>Check again</button>}
                      </p>
                      <p className="muted small">Questions and code go to {CONNECTIONS[id].sends}.</p>
                      {(id === 'anthropic' || id === 'openai')
                        ? <p className="muted small">Keys stay in data/settings.json on this Mac, readable by you only.</p>
                        : <p className="muted small">Sign-in is checked when you send a message.</p>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="muted small">Choose the model under the message box.</p>
        </fieldset>
        {editor && (
          <>
            <fieldset>
              <legend>Assistant modes</legend>
              <dl className="modes-list">
                <dt>Interview</dt>
                <dd>Follows the rules in the repo’s CLAUDE.md: explains the code, doesn’t solve it. Nothing checks its
                  replies, so it can slip.</dd>
                <dt>Open</dt>
                <dd>Proposes changes. You decide whether to apply each one.</dd>
              </dl>
              <p className="muted small">Both see the problem, source and tests. Neither can run or write anything.</p>
            </fieldset>
            <fieldset>
              <legend>Editor</legend>
              <label className="row">Theme
                <select value={editor.theme} onChange={(e) => editor.setTheme(e.target.value as Theme)}>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
              <label className="row">Text size
                <select value={editor.prefs.fontSize}
                  onChange={(e) => editor.setPrefs({ ...editor.prefs, fontSize: Number(e.target.value) })}>
                  {[12, 13, 14, 15, 16, 18].map((n) => <option key={n} value={n}>{n} px</option>)}
                </select>
              </label>
              {([['wordWrap', 'Wrap long lines'], ['minimap', 'Show minimap']] as const).map(([key, label]) => (
                <label key={key} className="row">{label}
                  <input type="checkbox" checked={editor.prefs[key]}
                    onChange={(e) => editor.setPrefs({ ...editor.prefs, [key]: e.target.checked })} />
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend id="shortcuts">Keyboard shortcuts</legend>
              <dl className="shortcuts">
                {SHORTCUTS.map(([keys, does]) => <div key={keys}><dt>{does}</dt><dd><kbd>{keys}</kbd></dd></div>)}
              </dl>
            </fieldset>
            <fieldset>
              <legend>Your work</legend>
              <p className="small">You edit a copy; the original problems never change. Code, notes, chat and results are
                saved in:</p>
              <p className="small path">{settings.data_dir}</p>
              <p className="muted small">Reset in the top bar discards one problem’s work.</p>
            </fieldset>
          </>
        )}
      </div>
    </div>
  );
}
