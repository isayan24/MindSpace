import { createFileRoute } from '@tanstack/react-router';
import { MfaVerifyCard } from '#/features/auth';

export const Route = createFileRoute('/mfa-verify')({
  component: MfaVerifyCard,
});
