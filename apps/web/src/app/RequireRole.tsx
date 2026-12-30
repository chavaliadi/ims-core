import { Outlet } from 'react-router';
import type { Role } from '@ims/shared';
import { useCurrentUser } from '../features/auth/hooks';
import { ErrorPage } from './ErrorPage';

export function RequireRole({ roles }: { roles: Role[] }) {
  const { data: user } = useCurrentUser();
  const allowed = Boolean(user && roles.some((r) => user.roles.includes(r)));

  if (!allowed) {
    return (
      <ErrorPage
        title="Access Restricted"
        message="You do not have permission to open this section."
      />
    );
  }

  return <Outlet />;
}
