import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Button } from '../components/ui/Button';
import { useCurrentUser, useLogout } from '../features/auth/hooks';
import { NotificationBell } from '../features/notifications/components/NotificationBell';
import { getImsCoreMenuForRoles, type NavSubGroup } from './menu';

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      className={`sidebar-chevron ${open ? 'open' : ''}`}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 3.5L10.5 8 6 12.5" />
    </svg>
  );
}

function DashboardIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="0.8" />
      <rect x="9" y="1.5" width="5.5" height="5.5" rx="0.8" />
      <rect x="1.5" y="9" width="5.5" height="5.5" rx="0.8" />
      <rect x="9" y="9" width="5.5" height="5.5" rx="0.8" />
    </svg>
  );
}

function FolderBoxIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="12" height="12" rx="1.5" />
      <path d="M5 8h6M8 5v6" />
    </svg>
  );
}

function SubMenuIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
    >
      <rect x="2" y="2" width="12" height="12" rx="1.5" />
      <path d="M2 6h12M6 6v8" />
    </svg>
  );
}

export function Layout() {
  const { data: user } = useCurrentUser();
  const logoutMutation = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const initialFormsOpen =
    location.pathname.startsWith('/documents') ||
    location.pathname.startsWith('/approvals') ||
    location.pathname.startsWith('/requests');
  const initialReportsOpen = location.pathname.startsWith('/reports');
  const initialSetupOpen = location.pathname.startsWith('/setup');

  const [imsCoreOpen, setImsCoreOpen] = useState(true);
  const [subOpen, setSubOpen] = useState<Record<NavSubGroup['key'], boolean>>({
    forms: initialFormsOpen || (!initialReportsOpen && !initialSetupOpen),
    reports: initialReportsOpen,
    setup: initialSetupOpen,
  });

  if (!user) return null;

  const groups = getImsCoreMenuForRoles(user.roles);

  const handleSignOut = async () => {
    await logoutMutation.mutateAsync();
    navigate('/login', { replace: true });
  };

  const handleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (document.documentElement.requestFullscreen) {
      void document.documentElement.requestFullscreen();
    }
  };

  const toggleSubGroup = (key: NavSubGroup['key']) => {
    setSubOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Main navigation">
        <Link to="/" className="sidebar-brand" onClick={() => setSidebarOpen(false)}>
          <span className="sidebar-logo-slot"><img src="/logo.jpg" alt="" /></span>
          <span className="sidebar-brand-title">IMS PORTAL</span>
        </Link>

        <div className="sidebar-scroll">
          <div className="sidebar-section-label">MAIN MENU</div>
          <nav className="sidebar-nav">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
              onClick={() => setSidebarOpen(false)}
            >
              <DashboardIcon />
              <span>Dashboard</span>
            </NavLink>

            <button
              type="button"
              className="sidebar-trigger"
              aria-expanded={imsCoreOpen}
              onClick={() => setImsCoreOpen((open) => !open)}
            >
              <FolderBoxIcon />
              <span className="sidebar-trigger-label">IMS Core</span>
              <ChevronIcon open={imsCoreOpen} />
            </button>

            {imsCoreOpen ? (
              <div className="sidebar-nav">
                {groups.map((group) => (
                  <div key={group.key}>
                    <button
                      type="button"
                      className="sidebar-trigger sidebar-subtrigger"
                      aria-expanded={subOpen[group.key]}
                      onClick={() => toggleSubGroup(group.key)}
                    >
                      <SubMenuIcon />
                      <span className="sidebar-trigger-label">{group.label}</span>
                      <ChevronIcon open={subOpen[group.key]} />
                    </button>
                    {subOpen[group.key] ? (
                      <div className="sidebar-nav">
                        {group.items.map((item) => (
                          <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.to === '/documents'}
                            className={({ isActive }) =>
                              `sidebar-link sidebar-sublink ${isActive ? 'active' : ''}`
                            }
                            onClick={() => setSidebarOpen(false)}
                          >
                            {item.label}
                          </NavLink>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </nav>
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-power-btn"
            aria-label="Sign out"
            title="Sign out"
            disabled={logoutMutation.isPending}
            onClick={() => void handleSignOut()}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 2v10" />
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            </svg>
          </button>
        </div>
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
            <button
              type="button"
              className="icon-btn"
              aria-label="Go back"
              title="Back"
              onClick={() => navigate(-1)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label="Toggle fullscreen"
              title="Toggle fullscreen"
              onClick={handleFullscreen}
            >
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M8 3H5a2 2 0 0 0-2 2v3" />
                <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
                <path d="M3 16v3a2 2 0 0 0 2 2h3" />
                <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
              </svg>
            </button>
          </div>

          <div className="topbar-right">
            <div className="topbar-user">
              <span className="topbar-user-name">{user.fullName}</span>
              <span className="user-avatar" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
                </svg>
                <span className="user-avatar-dot" />
              </span>
            </div>
            <NotificationBell />
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
