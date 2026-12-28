import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authed/settings')({
  component: () => <div className="p-8 text-sm text-zinc-400">Feature Flags & Maintenance Mode (Phase 4)</div>,
});
