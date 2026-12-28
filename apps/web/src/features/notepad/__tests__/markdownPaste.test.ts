import { describe, it, expect } from 'vitest';
import {
  looksLikeMarkdown,
  markdownToSafeTiptapHtml,
  transformTaskListsForTiptap,
} from '../utils/markdownPaste';

describe('markdownPaste', () => {
  describe('looksLikeMarkdown', () => {
    it('detects headings, bold, inline code, lists, quotes, rules, and task items', () => {
      expect(looksLikeMarkdown('### 1. Daily Drivers')).toBe(true);
      expect(looksLikeMarkdown('Here are the **essential** skills')).toBe(true);
      expect(looksLikeMarkdown('Run `pnpm test` to verify')).toBe(true);
      expect(looksLikeMarkdown('---')).toBe(true);
      expect(looksLikeMarkdown('> A quoted note')).toBe(true);
      expect(looksLikeMarkdown('```ts\nconst x = 1;\n```')).toBe(true);
      expect(looksLikeMarkdown('- [ ] First task')).toBe(true);
      expect(looksLikeMarkdown('- Item one\n- Item two')).toBe(true);
      expect(looksLikeMarkdown('Check [MindSpace](https://mind.syan.space)')).toBe(true);
    });

    it('avoids false positives on plain prose, URLs, and file paths', () => {
      expect(looksLikeMarkdown('Hello world, just a normal sentence.')).toBe(false);
      expect(looksLikeMarkdown('https://example.com/docs/getting-started')).toBe(false);
      expect(looksLikeMarkdown('/home/saayaan/Downloads/app.AppImage')).toBe(false);
      expect(looksLikeMarkdown('a')).toBe(false);
      expect(looksLikeMarkdown('')).toBe(false);
    });
  });

  describe('markdownToSafeTiptapHtml', () => {
    it('converts copied AI/Markdown bullet lists into structured HTML', () => {
      const input = [
        'Here are the **essential skills**:',
        '',
        '---',
        '',
        '### 1. Daily Drivers',
        '- **`verification-loop`** — Runs a 6-phase check.',
        '- **`tdd-workflow`** — Red-green-refactor workflow.',
      ].join('\n');

      const html = markdownToSafeTiptapHtml(input);
      expect(html).toContain('<strong>essential skills</strong>');
      expect(html).toContain('<hr>');
      expect(html).toContain('<h3>1. Daily Drivers</h3>');
      expect(html).toContain('<ul>');
      expect(html).toContain('<strong><code>verification-loop</code></strong>');
      expect(html).toContain('<strong><code>tdd-workflow</code></strong>');
    });

    it('converts GFM task lists into Tiptap taskList / taskItem markup', () => {
      const html = markdownToSafeTiptapHtml('- [ ] Write tests\n- [x] Ship fix');
      expect(html).toContain('data-type="taskList"');
      expect(html).toContain('data-type="taskItem" data-checked="false"');
      expect(html).toContain('data-type="taskItem" data-checked="true"');
    });

    it('neutralizes raw HTML and unsafe link protocols against XSS', () => {
      const malicious = [
        '### Safe heading',
        '<script>alert(1)</script>',
        '<img src="x" onerror="alert(2)">',
        '',
        '[click](javascript:alert(3))',
      ].join('\n');

      const html = markdownToSafeTiptapHtml(malicious);
      expect(html).toContain('<h3>Safe heading</h3>');
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img ');
      expect(html).not.toContain('<a ');
      expect(html).not.toContain('javascript:');
      expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    });

    it('preserves normal checkboxes helper behavior', () => {
      const input = '<ul><li><input disabled="" type="checkbox" checked=""> Done</li></ul>';
      expect(transformTaskListsForTiptap(input)).toContain(
        '<ul data-type="taskList"><li data-type="taskItem" data-checked="true">Done</li></ul>'
      );
    });
  });
});
