// Monaco is bundled locally so the editor works offline and loads nothing from a CDN.
import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/features/register.all';
import 'monaco-editor/languages/definitions/css/register';
import 'monaco-editor/languages/definitions/html/register';
import 'monaco-editor/languages/definitions/ini/register';
import 'monaco-editor/languages/definitions/javascript/register';
import 'monaco-editor/languages/definitions/markdown/register';
import 'monaco-editor/languages/definitions/python/register';
import 'monaco-editor/languages/definitions/typescript/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import { loader } from '@monaco-editor/react';

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

const LANGUAGES: Record<string, string> = {
  py: 'python', js: 'javascript', jsx: 'javascript', ts: 'typescript', tsx: 'typescript',
  html: 'html', css: 'css', md: 'markdown', toml: 'ini', ini: 'ini',
};

export const languageFor = (path: string) => LANGUAGES[path.split('.').pop() ?? ''] ?? 'plaintext';
export default monaco;

// The editor sits on the app's own surfaces instead of Monaco's stock greys.
monaco.editor.defineTheme('ide-light', {
  base: 'vs', inherit: true, rules: [],
  colors: { 'editor.background': '#ffffff', 'editorLineNumber.foreground': '#6b6b6b' },
});
monaco.editor.defineTheme('ide-dark', {
  base: 'vs-dark', inherit: true, rules: [],
  colors: { 'editor.background': '#1e1e1e', 'editorLineNumber.foreground': '#858585' },
});
