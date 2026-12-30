import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

it('shows the unit table without developer configuration text when Maps is unavailable', async () => {
  vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', '');
  vi.resetModules();
  const { PlantMap } = await import('./PlantMap');

  render(
    <PlantMap
      plants={[
        {
          id: 1,
          code: 'UNIT-1',
          name: 'Example Unit',
          latitude: 12,
          longitude: 77,
          publishedCount: 4,
          underReviewCount: 2,
        },
      ]}
    />,
  );

  expect(screen.getByRole('table')).toBeTruthy();
  expect(screen.getByText('Example Unit')).toBeTruthy();
  expect(screen.queryByText(/VITE_GOOGLE_MAPS_API_KEY/)).toBeNull();
});
