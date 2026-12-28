import { BubbleMenu } from '@tiptap/react/menus';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  Italic,
  Strikethrough,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  RemoveFormatting,
} from 'lucide-react';
import {
  useActiveFormatState,
  clearEditorFormatting,
} from '../hooks/useActiveFormatState';

export interface BubbleMenuToolbarProps {
  editor: Editor | null;
}

export function BubbleMenuToolbar({ editor }: BubbleMenuToolbarProps) {
  const active = useActiveFormatState(editor);

  if (!editor) {
    return null;
  }

  const items = [
    {
      label: 'Bold',
      title: 'Bold (Ctrl+B)',
      icon: Bold,
      action: () => editor.chain().focus().toggleBold().run(),
      isActive: active.bold,
    },
    {
      label: 'Italic',
      title: 'Italic (Ctrl+I)',
      icon: Italic,
      action: () => editor.chain().focus().toggleItalic().run(),
      isActive: active.italic,
    },
    {
      label: 'Strike',
      title: 'Strikethrough',
      icon: Strikethrough,
      action: () => editor.chain().focus().toggleStrike().run(),
      isActive: active.strike,
    },
    {
      label: 'Code',
      title: 'Inline Code',
      icon: Code,
      action: () => editor.chain().focus().toggleCode().run(),
      isActive: active.code,
    },
    { type: 'divider' as const },
    {
      label: 'H1',
      title: 'Heading 1',
      icon: Heading1,
      action: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
      isActive: active.h1,
    },
    {
      label: 'H2',
      title: 'Heading 2',
      icon: Heading2,
      action: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
      isActive: active.h2,
    },
    {
      label: 'H3',
      title: 'Heading 3',
      icon: Heading3,
      action: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
      isActive: active.h3,
    },
    { type: 'divider' as const },
    {
      label: 'Bullet List',
      title: 'Bullet List',
      icon: List,
      action: () => editor.chain().focus().toggleBulletList().run(),
      isActive: active.bulletList,
    },
    {
      label: 'Ordered List',
      title: 'Numbered List',
      icon: ListOrdered,
      action: () => editor.chain().focus().toggleOrderedList().run(),
      isActive: active.orderedList,
    },
    {
      label: 'Quote',
      title: 'Blockquote',
      icon: Quote,
      action: () => editor.chain().focus().toggleBlockquote().run(),
      isActive: active.blockquote,
    },
    { type: 'divider' as const },
    {
      label: 'Clear Format',
      title: 'Clear formatting (Ctrl+\\)',
      icon: RemoveFormatting,
      action: () => clearEditorFormatting(editor),
      isActive: false,
      disabled: !active.hasAnyFormat,
    },
  ];

  return (
    <BubbleMenu
      editor={editor}
      className="flex items-center gap-0.5 rounded-card border border-[var(--border)] bg-[var(--surface)] p-1 shadow-elevated animate-in fade-in zoom-in-95 duration-100 z-50"
    >
      {items.map((item, index) => {
        if ('type' in item && item.type === 'divider') {
          return (
            <div
              key={`div-${index}`}
              className="mx-0.5 h-4 w-px bg-[var(--border)]"
            />
          );
        }

        const Icon = item.icon!;
        const isItemActive = Boolean(item.isActive);
        const isDisabled = Boolean('disabled' in item && item.disabled);

        return (
          <button
            key={item.label}
            type="button"
            title={item.title}
            aria-label={item.label}
            aria-pressed={isItemActive}
            disabled={isDisabled}
            onMouseDown={(e) => {
              if (isDisabled) return;
              // Prevent losing selection focus when clicking toolbar buttons
              e.preventDefault();
              item.action!();
            }}
            className={`flex h-6 w-6 items-center justify-center rounded border transition-colors ${
              isItemActive
                ? 'border-[var(--primary-border)] bg-[var(--primary-soft)] text-[var(--primary)] font-semibold cursor-pointer'
                : isDisabled
                ? 'border-transparent text-[var(--text-muted)]/40 cursor-not-allowed'
                : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
          </button>
        );
      })}
    </BubbleMenu>
  );
}
