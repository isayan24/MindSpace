import { useEffect } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { BubbleMenuToolbar } from './BubbleMenuToolbar';
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  Quote,
  Code,
} from 'lucide-react';

export interface RichTextEditorProps {
  content?: string;
  onChange?: (html: string) => void;
  placeholder?: string;
  editable?: boolean;
  minHeight?: string;
  maxHeight?: string;
  className?: string;
}

export function RichTextEditor({
  content = '',
  onChange,
  placeholder = 'Write your note, thoughts, or paste text here... Select text to format.',
  editable = true,
  minHeight = '180px',
  maxHeight,
  className = '',
}: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
      }),
      Placeholder.configure({
        placeholder,
      }),
    ],
    content,
    editable,
    editorProps: {
      attributes: {
        class: `prose prose-sm dark:prose-invert max-w-none focus:outline-none text-[var(--text-primary)]`,
        style: `min-height: ${minHeight};`,
      },
    },
    onUpdate: ({ editor }) => {
      onChange?.(editor.getHTML());
    },
  });

  // Keep content in sync if updated from outside
  useEffect(() => {
    if (editor && content !== undefined && editor.getHTML() !== content) {
      // Only set if different to preserve cursor pos
      const current = editor.getHTML();
      if (current !== content && (current === '<p></p>' || content === '')) {
        editor.commands.setContent(content, { emitUpdate: false });
      }
    }
  }, [content, editor]);

  if (!editor) {
    return (
      <div
        className="flex items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)] p-6"
        style={{ minHeight }}
      >
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--primary)] border-t-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`group/editor flex flex-col rounded-xl border border-[var(--border)] bg-[var(--surface)] transition-all ${
        editable
          ? 'focus-within:border-[var(--primary)] focus-within:ring-2 focus-within:ring-[var(--primary-soft)]'
          : ''
      } overflow-hidden ${className}`}
    >
      {/* Top Quick Format Toolbar (Fixed at top for easy access) */}
      {editable && (
        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5">
          <button
            type="button"
            title="Heading 1"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleHeading({ level: 1 }).run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('heading', { level: 1 })
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Heading1 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="Heading 2"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleHeading({ level: 2 }).run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('heading', { level: 2 })
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Heading2 className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--border)]" />

          <button
            type="button"
            title="Bold (Ctrl+B)"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleBold().run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('bold')
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="Italic (Ctrl+I)"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleItalic().run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('italic')
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="Strikethrough"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleStrike().run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('strike')
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="Inline Code"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleCode().run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('code')
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          <div className="mx-1 h-4 w-px bg-[var(--border)]" />

          <button
            type="button"
            title="Bullet List"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleBulletList().run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('bulletList')
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="Numbered List"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleOrderedList().run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('orderedList')
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            title="Blockquote"
            onMouseDown={(e) => {
              e.preventDefault();
              editor.chain().focus().toggleBlockquote().run();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded transition-colors cursor-pointer ${
              editor.isActive('blockquote')
                ? 'bg-[var(--primary-soft)] text-[var(--primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Quote className="h-3.5 w-3.5" />
          </button>

          <div className="ml-auto text-[11px] text-[var(--text-muted)] font-normal hidden sm:block">
            Select text for floating toolbar
          </div>
        </div>
      )}

      {/* Floating ChatGPT / Notion Style Tooltip */}
      {editable && <BubbleMenuToolbar editor={editor} />}

      {/* Content Area */}
      <div
        className={`p-3.5 cursor-text ${maxHeight ? 'overflow-y-auto' : ''}`}
        style={maxHeight ? { maxHeight } : undefined}
        onClick={(e) => {
          if (e.target === e.currentTarget && !window.getSelection()?.toString()) {
            editor.commands.focus();
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
