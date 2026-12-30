import type { Role } from '@ims/shared';

export interface NavLeafItem {
  label: string;
  to: string;
  roles?: Role[];
}

export interface NavSubGroup {
  key: 'forms' | 'reports' | 'setup';
  label: string;
  roles?: Role[];
  items: NavLeafItem[];
}

const IMS_CORE_GROUPS: NavSubGroup[] = [
  {
    key: 'forms',
    label: 'Forms',
    items: [
      { label: 'Documents', to: '/documents' },
      { label: 'Upload Document', to: '/documents/upload' },
      { label: 'Approval Inbox', to: '/approvals', roles: ['HOD', 'MR', 'IMS_ADMIN'] },
      { label: 'My Requests', to: '/requests/mine' },
    ],
  },
  {
    key: 'reports',
    label: 'Reports',
    items: [
      { label: 'Approved Documents', to: '/reports/approved' },
      { label: 'Pending Requests', to: '/reports/pending' },
      { label: 'Deleted Documents', to: '/reports/deleted' },
    ],
  },
  {
    key: 'setup',
    label: 'Setup',
    roles: ['IMS_ADMIN'],
    items: [
      { label: 'Users', to: '/setup/users', roles: ['IMS_ADMIN'] },
      { label: 'Approver Mapping', to: '/setup/approver-mappings', roles: ['IMS_ADMIN'] },
      { label: 'Master Data', to: '/setup/master-data', roles: ['IMS_ADMIN'] },
      { label: 'ISO Clauses', to: '/setup/iso-clauses', roles: ['IMS_ADMIN'] },
      {
        label: 'ISO Clause Sections',
        to: '/setup/iso-clause-sections',
        roles: ['IMS_ADMIN'],
      },
      {
        label: 'ISO Clause Sub Sections',
        to: '/setup/iso-clause-sub-sections',
        roles: ['IMS_ADMIN'],
      },
    ],
  },
];

export function getImsCoreMenuForRoles(roles: Role[]): NavSubGroup[] {
  return IMS_CORE_GROUPS.filter(
    (group) => !group.roles || group.roles.some((required) => roles.includes(required)),
  )
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) => !item.roles || item.roles.some((required) => roles.includes(required)),
      ),
    }))
    .filter((group) => group.items.length > 0);
}
