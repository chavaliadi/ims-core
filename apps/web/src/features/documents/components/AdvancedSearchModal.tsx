import { useEffect, useState } from 'react';
import type { LookupsResponseDto } from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { Modal } from '../../../components/ui/Modal';

export interface SearchFilterValues {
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
  onClose: () => void;
  onApply: (next: SearchFilterValues) => void;
}

export function AdvancedSearchModal({
  open,
  initial,
  lookups,
  onClose,
  onApply,
}: AdvancedSearchModalProps) {
  const [documentId, setDocumentId] = useState(initial.documentId ?? '');
  const [q, setQ] = useState(initial.q ?? '');
  const [divisionId, setDivisionId] = useState<string>(initial.divisionId ? String(initial.divisionId) : '');
  const [departmentId, setDepartmentId] = useState<string>(
    initial.departmentId ? String(initial.departmentId) : '',
  );
  const [sectionId, setSectionId] = useState<string>(initial.sectionId ? String(initial.sectionId) : '');
  const [categoryId, setCategoryId] = useState<string>(
    initial.categoryId ? String(initial.categoryId) : '',
  );

  useEffect(() => {
    if (!open) return;
    setDocumentId(initial.documentId ?? '');
    setQ(initial.q ?? '');
    setDivisionId(initial.divisionId ? String(initial.divisionId) : '');
    setDepartmentId(initial.departmentId ? String(initial.departmentId) : '');
    setSectionId(initial.sectionId ? String(initial.sectionId) : '');
    setCategoryId(initial.categoryId ? String(initial.categoryId) : '');
  }, [open, initial]);

  const sections = (lookups?.sections ?? []).filter((sec) => {
    if (divisionId && sec.divisionId !== Number(divisionId)) return false;
    if (departmentId && sec.departmentId !== Number(departmentId)) return false;
    return true;
  });

  const handleSubmit = () => {
    onApply({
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
      title="Advanced Document Search"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            Apply Filters
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <FormField label="Document ID (partial)" htmlFor="adv-doc-id">
          <input
            id="adv-doc-id"
            className="form-input"
            value={documentId}
            onChange={(e) => setDocumentId(e.target.value)}
            placeholder="e.g. S1/EMS/02"
          />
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
            <option value="">All divisions</option>
            {lookups?.divisions.map((div) => (
              <option key={div.id} value={div.id}>
                {div.code} — {div.name}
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
            <option value="">All departments</option>
            {lookups?.departments.map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.code} — {dept.name}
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
            <option value="">All sections</option>
            {sections.map((sec) => (
              <option key={sec.id} value={sec.id}>
                {sec.code} — {sec.name}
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
            <option value="">All categories</option>
            {lookups?.categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.code} — {cat.name}
              </option>
            ))}
          </select>
        </FormField>
      </div>
    </Modal>
  );
}
