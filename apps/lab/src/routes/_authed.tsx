import { Outlet, createFileRoute } from '@tanstack/react-router';
import { AdminAuthGuard } from '#/components/guards';
import { AdminShell } from '#/components/layout';

export const Route = createFileRoute('/_authed')({
  component: () => (
    <AdminAuthGuard>
      <AdminShell>
        <Outlet />
      </AdminShell>
    </AdminAuthGuard>
  ),
});
