import { useEffect, useState } from 'react';
import type { editor } from 'monaco-editor/editor/editor.api';

interface Props { instance: editor.IStandaloneCodeEditor | null; path: string; locked: boolean; saveState: string }

/** Owns the caret position, so moving it re-renders this bar and nothing else. */
export default function StatusBar({ instance, path, locked, saveState }: Props) {
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  useEffect(() => {
    if (!instance) return;
    const read = () => {
      const position = instance.getPosition();
      if (position) setCursor({ line: position.lineNumber, column: position.column });
    };
    read();
    const subscriptions = [instance.onDidChangeCursorPosition(read), instance.onDidChangeModel(read)];
    return () => subscriptions.forEach((s) => s.dispose());
  }, [instance]);

  return (
    <div className="status num">
      {/* Failures are announced by the banner; "Saving…" after each pause would only talk over typing. */}
      <span className={saveState.startsWith('Not saved') ? 'tone-fail' : undefined}>
        {locked ? 'Read-only test file' : saveState}
      </span>
      <span className="spacer" />
      {path && (
        <>
          <span className="status-hint" title="Tab normally indents. This makes it move focus instead.">⌃⇧M: Tab moves focus</span>
          <span>Ln {cursor.line}, Col {cursor.column}</span>
          <span>Spaces: {path.endsWith('.py') ? 4 : 2}</span>
        </>
      )}
    </div>
  );
}
