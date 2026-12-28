import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authed/sync')({
  component: () => <div className="p-8 text-sm text-zinc-400">Sync & Scratchpad Ops (Phase 4)</div>,
});
