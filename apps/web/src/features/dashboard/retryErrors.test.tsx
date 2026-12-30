import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { DashboardPage } from './pages/DashboardPage';
import { NotificationBell } from '../notifications/components/NotificationBell';

const retryMocks = vi.hoisted(() => ({
  useDashboardPlants: vi.fn(),
  useDashboardSummary: vi.fn(),
  useUnreadNotificationCount: vi.fn(),
}));

vi.mock('./hooks', () => ({
  useDashboardPlants: retryMocks.useDashboardPlants,
  useDashboardSummary: retryMocks.useDashboardSummary,
}));
vi.mock('../notifications/hooks', () => ({
  useUnreadNotificationCount: retryMocks.useUnreadNotificationCount,
}));
vi.mock('./components/PlantMap', () => ({
  PlantMap: () => <div>Plant map</div>,
}));
vi.mock('./components/ImsPyramid', () => ({
  ImsPyramid: () => <div>IMS structure</div>,
}));

beforeEach(() => {
  retryMocks.useDashboardSummary.mockReturnValue({
    data: {
      approved: { ownDivision: 1, total: 1 },
      underReview: { ownDivision: 0, total: 0 },
      rejected: { ownDivision: 0, total: 0 },
      deleted: { ownDivision: 0, total: 0 },
      pyramid: [],
    },
    isLoading: false,
    isError: false,
  });
  retryMocks.useDashboardPlants.mockReturnValue({
    data: [],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
  retryMocks.useUnreadNotificationCount.mockReturnValue({
    data: 3,
    isError: false,
    refetch: vi.fn(),
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('retryable request errors', () => {
  it('shows an error and retries when plant locations fail', () => {
    const refetch = vi.fn();
    retryMocks.useDashboardPlants.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch,
    });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert').textContent).toContain('Unable to load plant locations');
    fireEvent.click(screen.getByRole('button', { name: 'Retry plant locations' }));
    expect(refetch).toHaveBeenCalledOnce();
    expect(screen.queryByText('Plant map')).toBeNull();
  });

  it('shows an error and retries when the unread count fails without showing zero', () => {
    const refetch = vi.fn();
    retryMocks.useUnreadNotificationCount.mockReturnValue({
      data: undefined,
      isError: true,
      refetch,
    });

    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert').textContent).toContain('Unread count unavailable');
    expect(screen.queryByText('0')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry unread count' }));
    expect(refetch).toHaveBeenCalledOnce();
  });

  it('continues to show the unread badge when the count loads', () => {
    retryMocks.useUnreadNotificationCount.mockReturnValue({
      data: 3,
      isError: false,
      refetch: vi.fn(),
    });

    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>,
    );

    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
