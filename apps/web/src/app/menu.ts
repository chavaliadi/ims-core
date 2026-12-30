import type { Role } from '@ims/shared';

export interface MenuItem {
  label: string;
  to: string;
  roles?: Role[];
}

export interface MenuGroup {
  title: string;
  items: MenuItem[];
}

const MENU_GROUPS: MenuGroup[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'Dashboard', to: '/' },
      { label: 'Documents', to: '/documents' },
      { label: 'Upload Document', to: '/documents/upload' },
    ],
  },
  {
    title: 'Approvals',
    items: [
      { label: 'Approval Inbox', to: '/approvals', roles: ['HOD', 'MR', 'IMS_ADMIN'] },
      { label: 'My Requests', to: '/requests/mine' },
      { label: 'Notifications', to: '/notifications' },
    ],
  },
  {
    title: 'Reports',
    items: [
      { label: 'Approved Report', to: '/reports/approved' },
      { label: 'Pending Report', to: '/reports/pending' },
      { label: 'Deleted Report', to: '/reports/deleted' },
    ],
  },
  {
    title: 'Setup',
    items: [
      { label: 'Master Data', to: '/setup/master-data', roles: ['IMS_ADMIN'] },
      { label: 'Users', to: '/setup/users', roles: ['IMS_ADMIN'] },
      { label: 'Approver Mappings', to: '/setup/approver-mappings', roles: ['IMS_ADMIN'] },
    ],
  },
];

export function getMenuForRoles(roles: Role[]): MenuGroup[] {
  return MENU_GROUPS.map((group) => ({
    title: group.title,
    items: group.items.filter(
      (item) => !item.roles || item.roles.some((required) => roles.includes(required)),
    ),
  })).filter((group) => group.items.length > 0);
}
