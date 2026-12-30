import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { DocumentListPage } from './DocumentListPage';

const queryMocks = vi.hoisted(() => ({
  useDocuments: vi.fn(),
  useLookups: vi.fn(),
}));

vi.mock('../hooks', () => ({
  useDocuments: queryMocks.useDocuments,
  useLookups: queryMocks.useLookups,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('offers All and requests all document statuses from the API', () => {
  queryMocks.useLookups.mockReturnValue({
    data: { divisions: [], departments: [], sections: [], categories: [] },
  });
  queryMocks.useDocuments.mockReturnValue({
    data: { data: [], page: 1, pageSize: 20, total: 0 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });

  render(
    <MemoryRouter initialEntries={['/documents?status=ALL']}>
      <Routes>
        <Route path="/documents" element={<DocumentListPage />} />
      </Routes>
    </MemoryRouter>,
  );

  const statusFilter = screen.getByRole('combobox', { name: 'Document status' });
  expect((statusFilter as HTMLSelectElement).value).toBe('ALL');
  expect(screen.getByRole('option', { name: 'All' })).toBeTruthy();
  expect(queryMocks.useDocuments).toHaveBeenCalledWith(
    expect.objectContaining({ status: 'ALL' }),
  );
});
