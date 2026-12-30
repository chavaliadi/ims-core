import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ToastProvider } from '../../../components/ui/Toast';
import type { LookupsResponseDto } from '@ims/shared';
import { ApproverMappingPage } from './ApproverMappingPage';
import { MasterDataPage } from './MasterDataPage';
import { UsersPage } from './UsersPage';
import { UserForm } from '../components/UserForm';

const setupMocks = vi.hoisted(() => ({
  useLookups: vi.fn(),
  useAdminUsers: vi.fn(),
  useApproverMappings: vi.fn(),
  useMasterList: vi.fn(),
  useCreateUser: vi.fn(),
  useUpdateUser: vi.fn(),
  useCreateApproverMapping: vi.fn(),
  useDeactivateApproverMapping: vi.fn(),
  useSaveMasterItem: vi.fn(),
}));

vi.mock('../../documents/hooks', () => ({ useLookups: setupMocks.useLookups }));
vi.mock('../hooks', () => ({
  useAdminUsers: setupMocks.useAdminUsers,
  useApproverMappings: setupMocks.useApproverMappings,
  useMasterList: setupMocks.useMasterList,
  useCreateUser: setupMocks.useCreateUser,
  useUpdateUser: setupMocks.useUpdateUser,
  useCreateApproverMapping: setupMocks.useCreateApproverMapping,
  useDeactivateApproverMapping: setupMocks.useDeactivateApproverMapping,
  useSaveMasterItem: setupMocks.useSaveMasterItem,
}));

function renderPage(page: React.ReactNode) {
  return render(<ToastProvider>{page}</ToastProvider>);
}

function makeUser(id: number, roles: ('USER' | 'HOD' | 'MR' | 'IMS_ADMIN')[] = ['USER']) {
  return {
    id,
    email: `user-${id}@test.local`,
    fullName: `Page User ${id}`,
    employeeCode: null,
    isActive: true,
    roles,
    sectionIds: [],
    assignments: [],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

const lookups: LookupsResponseDto = {
  divisions: [{ id: 1, code: 'S1', name: 'Unit-I/II' }],
  departments: [{ id: 1, code: '02', name: 'Mines' }],
  sections: [],
  standards: [],
  categories: [],
  isoClauses: [],
  isoClauseSections: [],
};

beforeEach(() => {
  setupMocks.useLookups.mockReturnValue({ data: lookups });
  setupMocks.useAdminUsers.mockImplementation(({ page = 1 } = {}) => ({
    data: {
      data: [makeUser(page === 1 ? 1 : 101, page === 1 ? ['USER'] : ['HOD'])],
      page,
      pageSize: 50,
      total: 101,
    },
    isLoading: false,
    isError: false,
  }));
  setupMocks.useApproverMappings.mockImplementation(({ page = 1 } = {}) => ({
    data: {
      data: [
        {
          id: page === 1 ? 1 : 101,
          level: 'HOD',
          userId: 1,
          userName: `Approver Mapping ${page === 1 ? 1 : 101}`,
          userEmail: 'approver@test.local',
          divisionId: 1,
          divisionCode: 'S1',
          divisionName: 'Unit-I/II',
          departmentId: 1,
          departmentCode: '02',
          departmentName: 'Mines',
          isActive: true,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      page,
      pageSize: 50,
      total: 101,
    },
    isLoading: false,
    isError: false,
  }));
  setupMocks.useMasterList.mockImplementation((_entity, { page = 1 } = {}) => ({
    data: {
      data: [
        {
          id: page === 1 ? 1 : 101,
          code: `DIV${page === 1 ? 1 : 101}`,
          name: `Division ${page === 1 ? 1 : 101}`,
          latitude: null,
          longitude: null,
          isActive: true,
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      page,
      pageSize: 50,
      total: 101,
    },
    isLoading: false,
    isError: false,
  }));
  setupMocks.useCreateUser.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
  setupMocks.useUpdateUser.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
  setupMocks.useCreateApproverMapping.mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
  });
  setupMocks.useDeactivateApproverMapping.mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
  });
  setupMocks.useSaveMasterItem.mockReturnValue({ mutateAsync: vi.fn(), isPending: false });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Setup pagination', () => {
  it('reaches users beyond the first page', () => {
    renderPage(<UsersPage />);

    expect(screen.getByText('Page User 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Page User 101')).toBeTruthy();
  });

  it('reaches master data beyond the first page', () => {
    renderPage(<MasterDataPage />);

    expect(screen.getByText('DIV1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('DIV101')).toBeTruthy();
  });

  it('shows all three ISO clause master tabs', () => {
    renderPage(<MasterDataPage />);

    expect(screen.getByRole('tab', { name: 'ISO Clauses' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'ISO Clause Sections' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'ISO Clause Sub Sections' })).toBeTruthy();
  });

  it('opens the requested ISO clause master screen', () => {
    renderPage(<MasterDataPage initialEntity="iso-clause-sub-sections" />);

    expect(
      screen.getByRole('tab', { name: 'ISO Clause Sub Sections' }).getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByRole('button', { name: 'Add ISO Clause Sub Section' })).toBeTruthy();
  });

  it('shows the ancestor clause code in the ISO Clause Sub Sections list', () => {
    setupMocks.useMasterList.mockReturnValue({
      data: {
        data: [
          {
            id: 34,
            isoClauseCode: 'ISO-A',
            isoClauseSectionId: 12,
            isoClauseSectionCode: 'ISO-A.1',
            isoClauseSectionName: 'Section One',
            code: 'ISO-A.1.1',
            name: 'Sub-section One',
            isActive: true,
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        page: 1,
        pageSize: 50,
        total: 1,
      },
      isLoading: false,
      isError: false,
    });

    renderPage(<MasterDataPage initialEntity="iso-clause-sub-sections" />);

    expect(screen.getByText('ISO-A / ISO-A.1 / Section One')).toBeTruthy();
  });

  it('paginates mappings and the approver-user picker', () => {
    renderPage(<ApproverMappingPage />);

    expect(screen.getByText('Approver Mapping 1')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Approver Mapping 101')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add Mapping' }));
    const nextButtons = screen.getAllByRole('button', { name: 'Next page' });
    fireEvent.click(nextButtons[nextButtons.length - 1]!);

    expect(screen.getByRole('option', { name: /Page User 101/ })).toBeTruthy();
  });

  it('keeps section assignment choices beyond 100 available', () => {
    const allSections: LookupsResponseDto = {
      ...lookups,
      sections: Array.from({ length: 101 }, (_, index) => ({
        id: index + 1,
        divisionId: 1,
        departmentId: 1,
        code: String(index + 1).padStart(3, '0'),
        name: `Section ${index + 1}`,
      })),
    };

    render(
      <UserForm
        open
        initial={null}
        lookups={allSections}
        submitting={false}
        error={null}
        onClose={() => undefined}
        onSubmit={() => undefined}
      />,
    );

    expect(screen.getByLabelText(/S1 \/ Mines \/ 101 — Section 101/)).toBeTruthy();
  });
});
