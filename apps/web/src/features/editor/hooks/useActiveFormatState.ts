import { useEditorState, type Editor } from '@tiptap/react';

export interface ActiveFormatState {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  code: boolean;
  link: boolean;
  h1: boolean;
  h2: boolean;
  h3: boolean;
  bulletList: boolean;
  orderedList: boolean;
  taskList: boolean;
  blockquote: boolean;
  codeBlock: boolean;
  hasAnyFormat: boolean;
}

const DEFAULT_ACTIVE_STATE: ActiveFormatState = {
  bold: false,
  italic: false,
  strike: false,
  code: false,
  link: false,
  h1: false,
  h2: false,
  h3: false,
  bulletList: false,
  orderedList: false,
  taskList: false,
  blockquote: false,
  codeBlock: false,
  hasAnyFormat: false,
};

/**
 * Subscribes a toolbar component to live Tiptap selection/mark/node changes
 * using `useEditorState` so active buttons highlight reliably in Tiptap v3
 * without forcing full editor re-renders on every keystroke.
 */
export function useActiveFormatState(editor: Editor | null): ActiveFormatState {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e || e.isDestroyed) return DEFAULT_ACTIVE_STATE;

      const bold = e.isActive('bold');
      const italic = e.isActive('italic');
      const strike = e.isActive('strike');
      const code = e.isActive('code');
      const link = e.isActive('link');
      const h1 = e.isActive('heading', { level: 1 });
      const h2 = e.isActive('heading', { level: 2 });
      const h3 = e.isActive('heading', { level: 3 });
      const bulletList = e.isActive('bulletList');
      const orderedList = e.isActive('orderedList');
      const taskList = e.isActive('taskList');
      const blockquote = e.isActive('blockquote');
      const codeBlock = e.isActive('codeBlock');

      return {
        bold,
        italic,
        strike,
        code,
        link,
        h1,
        h2,
        h3,
        bulletList,
        orderedList,
        taskList,
        blockquote,
        codeBlock,
        hasAnyFormat:
          bold ||
          italic ||
          strike ||
          code ||
          link ||
          h1 ||
          h2 ||
          h3 ||
          bulletList ||
          orderedList ||
          taskList ||
          blockquote ||
          codeBlock,
      };
    },
  });

  return state ?? DEFAULT_ACTIVE_STATE;
}

/**
 * Clears all inline marks (bold, italic, strike, code, link) and resets
 * block-level nodes (headings, lists, quotes, code blocks) to plain paragraphs.
 */
export function clearEditorFormatting(editor: Editor | null): void {
  if (!editor || editor.isDestroyed) return;
  editor.chain().focus().unsetAllMarks().clearNodes().run();
}
