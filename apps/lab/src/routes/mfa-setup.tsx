import { createFileRoute } from '@tanstack/react-router';
import { MfaSetupCard } from '#/features/auth';

export const Route = createFileRoute('/mfa-setup')({
  component: MfaSetupCard,
});
