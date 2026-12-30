import { expect, it } from 'vitest';
import { getImsCoreMenuForRoles } from './menu';

it('shows the three ISO master screens only to IMS Admin', () => {
  const adminSetup = getImsCoreMenuForRoles(['IMS_ADMIN']).find((group) => group.key === 'setup');
  const userSetup = getImsCoreMenuForRoles(['USER']).find((group) => group.key === 'setup');

  expect(adminSetup?.items.map((item) => item.label)).toEqual(
    expect.arrayContaining(['ISO Clauses', 'ISO Clause Sections', 'ISO Clause Sub Sections']),
  );
  expect(userSetup).toBeUndefined();
});
