import { createFileRoute } from '@tanstack/react-router';
import { UserDetailView } from '#/features/users';

export const Route = createFileRoute('/_authed/users/$userId')({
  component: function UserDetailRoute() {
    const { userId } = Route.useParams();
    return <UserDetailView userId={userId} />;
  },
});
