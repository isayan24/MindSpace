import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authed/storage')({
  component: () => <div className="p-8 text-sm text-zinc-400">Storage & Orphan Cleanup (Phase 3/4)</div>,
});
