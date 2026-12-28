import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_authed/system')({
  component: () => <div className="p-8 text-sm text-zinc-400">System Health — API, PostgreSQL, Redis (Phase 3)</div>,
});
