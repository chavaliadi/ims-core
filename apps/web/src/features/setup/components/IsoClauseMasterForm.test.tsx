import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { LookupsResponseDto } from '@ims/shared';
import { MasterDataForm } from './MasterDataForm';

afterEach(cleanup);

const lookups: LookupsResponseDto = {
  divisions: [],
  departments: [],
  sections: [],
  standards: [],
  categories: [],
  isoClauses: [{ id: 12, code: 'DEMO-ISO-1', name: 'Clause (Demo)' }],
  isoClauseSections: [
    {
      id: 34,
      code: 'DEMO-ISO-1.1',
      name: 'Clause Section (Demo)',
    },
  ],
};

it('requires an ISO Clause parent when creating an ISO Clause Section', () => {
  const onSubmit = vi.fn();

  render(
    <MasterDataForm
      open
      entity="iso-clause-sections"
      initial={null}
      lookups={lookups}
      submitting={false}
      error={null}
      onClose={vi.fn()}
      onSubmit={onSubmit}
    />,
  );

  fireEvent.change(screen.getByRole('combobox', { name: /ISO Clause/ }), {
    target: { value: '12' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /^Code/ }), {
    target: { value: 'DEMO-ISO-1.2' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /^Name/ }), {
    target: { value: 'Another Clause Section (Demo)' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({
      isoClauseId: 12,
      code: 'DEMO-ISO-1.2',
      isActive: true,
    }),
  );
});

it('requires an ISO Clause Section parent when creating an ISO Clause Sub Section', () => {
  const onSubmit = vi.fn();

  render(
    <MasterDataForm
      open
      entity="iso-clause-sub-sections"
      initial={null}
      lookups={lookups}
      submitting={false}
      error={null}
      onClose={vi.fn()}
      onSubmit={onSubmit}
    />,
  );

  fireEvent.change(screen.getByRole('combobox', { name: /ISO Clause Section/ }), {
    target: { value: '34' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /^Code/ }), {
    target: { value: 'DEMO-ISO-1.1.1' },
  });
  fireEvent.change(screen.getByRole('textbox', { name: /^Name/ }), {
    target: { value: 'Clause Sub Section (Demo)' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({
      isoClauseSectionId: 34,
      code: 'DEMO-ISO-1.1.1',
      isActive: true,
    }),
  );
});
