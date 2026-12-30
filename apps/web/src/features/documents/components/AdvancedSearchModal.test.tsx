import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AdvancedSearchModal } from './AdvancedSearchModal';

afterEach(cleanup);

it('includes All as a document type and applies it as the status filter', () => {
  const onApply = vi.fn();

  render(
    <AdvancedSearchModal
      open
      initial={{ status: 'PUBLISHED' }}
      onClose={vi.fn()}
      onApply={onApply}
    />,
  );

  fireEvent.change(screen.getByLabelText('Document Type'), { target: { value: 'ALL' } });
  fireEvent.click(screen.getByRole('button', { name: 'Search' }));

  expect(onApply).toHaveBeenCalledWith(
    expect.objectContaining({ status: 'ALL' }),
  );
});
