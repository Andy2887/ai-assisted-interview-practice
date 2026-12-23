import { useEffect, useRef, useState } from 'react';
import { DiffEditor } from '@monaco-editor/react';
import { api } from './api';
import { languageFor } from './monaco';
import type { Edit } from './types';

interface Props {
  problemId: string;
  edit: Edit | null;
  theme: 'light' | 'dark';
  onApply: (edit: Edit) => Promise<string>;
  onClose: () => void;
}

/** A proposed change, side by side with what the file says now, until the candidate decides. */
export default function Review({ problemId, edit, theme, onApply, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    setCurrent(null);
    if (!edit) return dialog.current?.close();
    dialog.current?.showModal();
    api.readFile(problemId, edit.path).then(
      (data) => setCurrent(data.content),
      () => setCurrent(''), // a file that does not exist yet
    );
  }, [problemId, edit]);

  const applied = !!edit && current === edit.after;
  const moved = !!edit && current !== null && current !== edit.before && !applied;

  return (
    <dialog ref={dialog} className="dialog review" aria-labelledby="review-title" onClose={onClose}>
      {edit && (
        <>
          <h2 id="review-title">{edit.created ? 'New file' : 'Proposed change'}: <code>{edit.path}</code></h2>
          {moved && <p className="tone-warn">You have edited this file since it was proposed. Applying replaces your edits.</p>}
          {applied && <p className="muted">This change is already in the file.</p>}
          <div className="review-diff">
            {current !== null && (
              <DiffEditor
                original={current} modified={edit.after} language={languageFor(edit.path)}
                theme={theme === 'dark' ? 'ide-dark' : 'ide-light'}
                keepCurrentOriginalModel keepCurrentModifiedModel
                options={{ readOnly: true, renderSideBySide: false, minimap: { enabled: false }, fontSize: 12.5, scrollBeyondLastLine: false, automaticLayout: true,
                  // Only the change and a little around it: that is what is being judged.
                  hideUnchangedRegions: { enabled: true, contextLineCount: 4, minimumLineCount: 4 } }}
              />
            )}
          </div>
          {error && <p className="error-text" role="alert">{error}</p>}
          <div className="dialog-actions">
            <button className="btn" onClick={() => dialog.current?.close()} autoFocus>{applied ? 'Close' : 'Do not apply'}</button>
            {!applied && (
              <button className="btn primary" disabled={current === null} onClick={async () => {
                const failed = await onApply(edit);
                if (failed) setError(failed);
                else dialog.current?.close();
              }}>
                {moved ? 'Apply anyway' : 'Apply change'}
              </button>
            )}
          </div>
        </>
      )}
    </dialog>
  );
}
