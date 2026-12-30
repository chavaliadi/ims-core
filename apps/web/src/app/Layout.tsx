import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { ROLE_LABELS } from '@ims/shared';
import { Button } from '../components/ui/Button';
import { useCurrentUser, useLogout } from '../features/auth/hooks';
import { NotificationBell } from '../features/notifications/components/NotificationBell';
import { getMenuForRoles } from './menu';

export function Layout() {
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (!user) return null;

  const menuGroups = getMenuForRoles(user.roles);
  const roleLabel = user.roles.map((role) => ROLE_LABELS[role]).join(', ');

  const handleSignOut = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <span className="sidebar-brand-title">IMS Core</span>
          <span className="sidebar-brand-sub">Shree Cement Limited</span>
        </div>

        <nav className="sidebar-nav">
          {menuGroups.map((group) => (
            <div key={group.title} className="sidebar-group">
              <div className="sidebar-group-label">{group.title}</div>
              <div className="sidebar-nav">
                {group.items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/' || item.to === '/documents'}
                    className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                    onClick={() => setSidebarOpen(false)}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-left">
            <Button
              size="sm"
              variant="secondary"
              className="mobile-menu-toggle"
              aria-label="Toggle navigation menu"
              onClick={() => setSidebarOpen((open) => !open)}
            >
              Menu
            </Button>
            <span className="page-subtitle">Controlled ISO Document Library</span>
          </div>
          <div className="topbar-right">
            <NotificationBell />
            <div className="user-chip">
              <span className="user-chip-name">{user.fullName}</span>
              <span className="user-chip-role">{roleLabel}</span>
            </div>
            <Button
              size="sm"
              variant="secondary"
              disabled={logoutMutation.isPending}
              onClick={() => void handleSignOut()}
            >
              Sign out
            </Button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
