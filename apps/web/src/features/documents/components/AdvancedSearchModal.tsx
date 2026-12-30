import { useEffect, useState } from 'react';
import type { DocumentListFilterStatus, LookupsResponseDto } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { Modal } from '../../../components/ui/Modal';

export interface SearchFilterValues {
  status?: DocumentListFilterStatus;
  documentId?: string;
  q?: string;
  divisionId?: number;
  departmentId?: number;
  sectionId?: number;
  categoryId?: number;
}

export interface AdvancedSearchModalProps {
  open: boolean;
  initial: SearchFilterValues;
  lookups?: LookupsResponseDto;
  showDocumentType?: boolean;
  onClose: () => void;
  onApply: (next: SearchFilterValues) => void;
}

export function formatDepartmentOption(code: string, name: string): string {
  return `${code}--${name.toUpperCase()}`;
}

export function AdvancedSearchModal({
  open,
  initial,
  lookups,
  showDocumentType = true,
  onClose,
  onApply,
}: AdvancedSearchModalProps) {
  const [documentId, setDocumentId] = useState(initial.documentId ?? '');
  const [status, setStatus] = useState<DocumentListFilterStatus>(initial.status ?? 'PUBLISHED');
  const [divisionId, setDivisionId] = useState<string>(
    initial.divisionId ? String(initial.divisionId) : '',
  );
  const [departmentId, setDepartmentId] = useState<string>(
    initial.departmentId ? String(initial.departmentId) : '',
  );
  const [sectionId, setSectionId] = useState<string>(
    initial.sectionId ? String(initial.sectionId) : '',
  );
  const [categoryId, setCategoryId] = useState<string>(
    initial.categoryId ? String(initial.categoryId) : '',
  );
  const [q, setQ] = useState(initial.q ?? '');

  useEffect(() => {
    if (!open) return;
    setDocumentId(initial.documentId ?? '');
    setStatus(initial.status ?? 'PUBLISHED');
    setDivisionId(initial.divisionId ? String(initial.divisionId) : '');
    setDepartmentId(initial.departmentId ? String(initial.departmentId) : '');
    setSectionId(initial.sectionId ? String(initial.sectionId) : '');
    setCategoryId(initial.categoryId ? String(initial.categoryId) : '');
    setQ(initial.q ?? '');
  }, [open, initial]);

  const sections = (lookups?.sections ?? []).filter((sec) => {
    if (divisionId && sec.divisionId !== Number(divisionId)) return false;
    if (departmentId && sec.departmentId !== Number(departmentId)) return false;
    return true;
  });

  const sortedCategories = [...(lookups?.categories ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    onApply({
      status: showDocumentType ? status : initial.status,
      documentId: documentId.trim() || undefined,
      q: q.trim() || undefined,
      divisionId: divisionId ? Number(divisionId) : undefined,
      departmentId: departmentId ? Number(departmentId) : undefined,
      sectionId: sectionId ? Number(sectionId) : undefined,
      categoryId: categoryId ? Number(categoryId) : undefined,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      title="Advanced Search"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="advanced-search-form" variant="primary">
            Search
          </Button>
        </>
      }
    >
      <form id="advanced-search-form" onSubmit={handleSubmit} className="form-stack">
        <FormField label="Document Id" htmlFor="adv-doc-id">
          <input
            id="adv-doc-id"
            className="form-input"
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
            placeholder="e.g. S1/EMS/02"
          />
        </FormField>

        {showDocumentType ? (
          <FormField label="Document Type" htmlFor="adv-doc-type">
            <select
              id="adv-doc-type"
              className="form-select"
              value={status}
              onChange={(e) => setStatus(e.target.value as DocumentListFilterStatus)}
            >
              <option value="ALL">All</option>
              <option value="PUBLISHED">Approved</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="DRAFT">Draft</option>
              <option value="REJECTED">Rejected</option>
              <option value="DELETED">Deleted</option>
            </select>
          </FormField>
        ) : null}

        <FormField label="Division" htmlFor="adv-division">
          <select
            id="adv-division"
            className="form-select"
            value={divisionId}
            onChange={(e) => {
              setDivisionId(e.target.value);
              setSectionId('');
            }}
          >
            <option value="">All</option>
            {lookups?.divisions.map((div) => (
              <option key={div.id} value={div.id}>
                {div.name}-{div.code}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Department" htmlFor="adv-department">
          <select
            id="adv-department"
            className="form-select"
            value={departmentId}
            onChange={(e) => {
              setDepartmentId(e.target.value);
              setSectionId('');
            }}
          >
            <option value="">Select</option>
            {lookups?.departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {formatDepartmentOption(dept.code, dept.name)}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Section" htmlFor="adv-section">
          <select
            id="adv-section"
            className="form-select"
            value={sectionId}
            onChange={(e) => setSectionId(e.target.value)}
          >
            <option value="">Select</option>
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.code}--{sec.name.toUpperCase()}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Category" htmlFor="adv-category">
          <select
            id="adv-category"
            className="form-select"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
          >
            <option value="">--Select--</option>
            {sortedCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name.toUpperCase()}
              </option>
            ))}
          </select>
        </FormField>

        <FormField label="Title / Keyword" htmlFor="adv-title">
          <input
            id="adv-title"
            className="form-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="e.g. Fire Extinguisher"
          />
        </FormField>
      </form>
    </Modal>
  );
}
