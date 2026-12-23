import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { api, messageOf } from './api';
import { focusSoon } from './focusSoon';

/** A plain scratch pad for one problem. The assistant never sees it. */
function Notes({ problemId, focusToken }: { problemId: string; focusToken: number }) {
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState('');
  const unsaved = useRef<string | null>(null);
  const timer = useRef(0);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api.notes(problemId).then((data) => setText(data.content), (e) => setState(messageOf(e)));
  }, [problemId]);

  useEffect(() => {
    if (focusToken) return focusSoon(() => area.current);
  }, [focusToken]);

  const save = useCallback(() => {
    window.clearTimeout(timer.current);
    const content = unsaved.current;
    if (content === null) return;
    unsaved.current = null;
    api.saveNotes(problemId, content).then(
      () => setState('Saved'),
      (e) => { unsaved.current ??= content; setState(`Not saved: ${messageOf(e)}`); },
    );
  }, [problemId]);

  // Leaving the problem or closing the tab must not drop the last words.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (unsaved.current !== null) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      save();
    };
  }, [save]);

  return (
    <div className="notes">
      <div className="pane-head">
        <h2>Notes</h2>
        <span className={state.startsWith('Not saved') ? 'small error-text' : 'small muted'} role="status">{state}</span>
      </div>
      <textarea
        ref={area} aria-label="Notes for this problem" spellCheck={false}
        placeholder={text === null ? 'Loading…' : 'What you have noticed, what to try next'}
        value={text ?? ''} disabled={text === null} onBlur={save}
        onChange={(e) => {
          setText(e.target.value);
          unsaved.current = e.target.value;
          setState('Saving…');
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(save, 600);
        }}
      />
    </div>
  );
}

export default memo(Notes);
