import { useEffect, useState } from 'react';
import {
  createCategoryBodySchema,
  createDivisionBodySchema,
  createIsoClauseSectionBodySchema,
  createIsoClauseSubSectionBodySchema,
  createSectionBodySchema,
  createSimpleMasterBodySchema,
  type CategoryDto,
  type DepartmentDto,
  type DivisionDto,
  type IsoClauseDto,
  type IsoClauseSectionDto,
  type IsoClauseSubSectionDto,
  type LookupsResponseDto,
  type SectionDto,
  type StandardDto,
} from '@ims/shared';
import { Button } from '../../../components/ui/Button';
import { FormField } from '../../../components/ui/FormField';
import { Modal } from '../../../components/ui/Modal';
import type { MasterEntity } from '../api';

export type EditableMasterRecord =
  | DivisionDto
  | DepartmentDto
  | SectionDto
  | StandardDto
  | CategoryDto
  | IsoClauseDto
  | IsoClauseSectionDto
  | IsoClauseSubSectionDto
  | null;

export interface MasterDataFormProps {
  open: boolean;
  entity: MasterEntity;
  initial: EditableMasterRecord;
  lookups?: LookupsResponseDto;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void;
}

export function MasterDataForm({
  open,
  entity,
  initial,
  lookups,
  submitting,
  error,
  onClose,
  onSubmit,
}: MasterDataFormProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [isoClauseId, setIsoClauseId] = useState('');
  const [isoClauseSectionId, setIsoClauseSectionId] = useState('');
  const [pyramidLevel, setPyramidLevel] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLocalError(null);
    setCode(initial?.code ?? '');
    setName(initial?.name ?? '');
    setIsActive(initial?.isActive ?? true);

    if (entity === 'divisions' && initial && 'latitude' in initial) {
      setLatitude(initial.latitude !== null ? String(initial.latitude) : '');
      setLongitude(initial.longitude !== null ? String(initial.longitude) : '');
    } else {
      setLatitude('');
      setLongitude('');
    }

    if (entity === 'sections' && initial && 'divisionId' in initial) {
      setDivisionId(String(initial.divisionId));
      setDepartmentId(String(initial.departmentId));
    } else {
      setDivisionId('');
      setDepartmentId('');
    }

    if (entity === 'iso-clause-sections' && initial && 'isoClauseId' in initial) {
      setIsoClauseId(String(initial.isoClauseId));
    } else {
      setIsoClauseId('');
    }

    if (
      entity === 'iso-clause-sub-sections' &&
      initial &&
      'isoClauseSectionId' in initial
    ) {
      setIsoClauseSectionId(String(initial.isoClauseSectionId));
    } else {
      setIsoClauseSectionId('');
    }

    if (entity === 'categories' && initial && 'pyramidLevel' in initial) {
      setPyramidLevel(initial.pyramidLevel !== null ? String(initial.pyramidLevel) : '');
    } else {
      setPyramidLevel('');
    }
  }, [open, entity, initial]);

  const isoClauseOptions = [...(lookups?.isoClauses ?? [])];
  if (
    entity === 'iso-clause-sections' &&
    initial &&
    'isoClauseId' in initial &&
    !isoClauseOptions.some((clause) => clause.id === initial.isoClauseId)
  ) {
    isoClauseOptions.push({
      id: initial.isoClauseId,
      code: initial.isoClauseCode,
      name: initial.isoClauseName,
    });
  }

  const isoClauseSectionOptions = [...(lookups?.isoClauseSections ?? [])];
  if (
    entity === 'iso-clause-sub-sections' &&
    initial &&
    'isoClauseSectionId' in initial &&
    !isoClauseSectionOptions.some((section) => section.id === initial.isoClauseSectionId)
  ) {
    isoClauseSectionOptions.push({
      id: initial.isoClauseSectionId,
      isoClauseCode: initial.isoClauseCode,
      code: initial.isoClauseSectionCode,
      name: initial.isoClauseSectionName,
    });
  }

  const handleConfirm = () => {
    setLocalError(null);
    const missingParentError =
      entity === 'iso-clause-sections' && !isoClauseId
        ? 'Select a parent clause.'
        : entity === 'iso-clause-sub-sections' && !isoClauseSectionId
          ? 'Select a parent clause section.'
          : null;
    if (missingParentError) {
      setLocalError(missingParentError);
      return;
    }

    let body: Record<string, unknown>;
    let valid: boolean;
    let firstError = 'Please check the entered values.';

    if (entity === 'divisions') {
      const candidate = {
        code,
        name,
        latitude: latitude.trim() === '' ? null : Number(latitude),
        longitude: longitude.trim() === '' ? null : Number(longitude),
        isActive,
      };
      const parsed = createDivisionBodySchema.safeParse(candidate);
      valid = parsed.success;
      if (!parsed.success) firstError = parsed.error.issues[0]?.message ?? firstError;
      body = parsed.success ? parsed.data : {};
    } else if (entity === 'sections') {
      const candidate = {
        divisionId: Number(divisionId),
        departmentId: Number(departmentId),
        code,
        name,
        isActive,
      };
      const parsed = createSectionBodySchema.safeParse(candidate);
      valid = parsed.success;
      if (!parsed.success) firstError = parsed.error.issues[0]?.message ?? firstError;
      body = parsed.success ? parsed.data : {};
    } else if (entity === 'iso-clause-sections') {
      const candidate = {
        isoClauseId: Number(isoClauseId),
        code,
        name,
        isActive,
      };
      const parsed = createIsoClauseSectionBodySchema.safeParse(candidate);
      valid = parsed.success;
      if (!parsed.success) firstError = parsed.error.issues[0]?.message ?? firstError;
      body = parsed.success ? parsed.data : {};
    } else if (entity === 'iso-clause-sub-sections') {
      const candidate = {
        isoClauseSectionId: Number(isoClauseSectionId),
        code,
        name,
        isActive,
      };
      const parsed = createIsoClauseSubSectionBodySchema.safeParse(candidate);
      valid = parsed.success;
      if (!parsed.success) firstError = parsed.error.issues[0]?.message ?? firstError;
      body = parsed.success ? parsed.data : {};
    } else if (entity === 'categories') {
      const candidate = {
        code,
        name,
        pyramidLevel: pyramidLevel.trim() === '' ? null : Number(pyramidLevel),
        isActive,
      };
      const parsed = createCategoryBodySchema.safeParse(candidate);
      valid = parsed.success;
      if (!parsed.success) firstError = parsed.error.issues[0]?.message ?? firstError;
      body = parsed.success ? parsed.data : {};
    } else {
      const candidate = { code, name, isActive };
      const parsed = createSimpleMasterBodySchema.safeParse(candidate);
      valid = parsed.success;
      if (!parsed.success) firstError = parsed.error.issues[0]?.message ?? firstError;
      body = parsed.success ? parsed.data : {};
    }

    if (!valid) {
      setLocalError(firstError);
      return;
    }

    onSubmit(body);
  };

  const label =
    entity === 'iso-clauses'
      ? 'ISO Clause'
      : entity === 'iso-clause-sections'
        ? 'ISO Clause Section'
        : entity === 'iso-clause-sub-sections'
          ? 'ISO Clause Sub Section'
          : entity === 'categories'
            ? 'category'
            : entity.slice(0, -1);

  return (
    <Modal
      open={open}
      title={initial ? `Edit ${label}` : `Add ${label}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleConfirm} disabled={submitting}>
            {submitting ? 'Saving...' : 'Save'}
          </Button>
        </>
      }
    >
      <div className="form-stack">
        {localError || error ? (
          <div className="alert alert-error" role="alert">
            {localError ?? error}
          </div>
        ) : null}

        {entity === 'sections' ? (
          <div className="form-grid">
            <FormField label="Division" htmlFor="md-div" required>
              <select
                id="md-div"
                className="form-select"
                value={divisionId}
                onChange={(e) => setDivisionId(e.target.value)}
              >
                <option value="">Select division...</option>
                {lookups?.divisions.map((div) => (
                  <option key={div.id} value={div.id}>
                    {div.code} — {div.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Department" htmlFor="md-dept" required>
              <select
                id="md-dept"
                className="form-select"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
              >
                <option value="">Select department...</option>
                {lookups?.departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.code} — {dept.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
        ) : null}

        {entity === 'iso-clause-sections' ? (
          <FormField label="ISO Clause" htmlFor="md-iso-clause" required>
            <select
              id="md-iso-clause"
              className="form-select"
              value={isoClauseId}
              onChange={(e) => setIsoClauseId(e.target.value)}
            >
              <option value="">Select ISO clause...</option>
              {isoClauseOptions.map((clause) => (
                <option key={clause.id} value={clause.id}>
                  {clause.code} — {clause.name}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}

        {entity === 'iso-clause-sub-sections' ? (
          <FormField label="ISO Clause Section" htmlFor="md-iso-clause-section" required>
            <select
              id="md-iso-clause-section"
              className="form-select"
              value={isoClauseSectionId}
              onChange={(e) => setIsoClauseSectionId(e.target.value)}
            >
              <option value="">Select ISO clause section...</option>
              {isoClauseSectionOptions.map((section) => (
                <option key={section.id} value={section.id}>
                  {section.isoClauseCode} — {section.code} — {section.name}
                </option>
              ))}
            </select>
          </FormField>
        ) : null}

        <div className="form-grid">
          <FormField label="Code" htmlFor="md-code" required>
            <input
              id="md-code"
              className="form-input"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </FormField>
          <FormField label="Name" htmlFor="md-name" required>
            <input
              id="md-name"
              className="form-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </FormField>
        </div>

        {entity === 'divisions' ? (
          <div className="form-grid">
            <FormField label="Latitude (optional)" htmlFor="md-lat">
              <input
                id="md-lat"
                type="number"
                step="0.000001"
                className="form-input"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </FormField>
            <FormField label="Longitude (optional)" htmlFor="md-lng">
              <input
                id="md-lng"
                type="number"
                step="0.000001"
                className="form-input"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </FormField>
          </div>
        ) : null}

        {entity === 'categories' ? (
          <FormField label="IMS Pyramid Level (1–5)" htmlFor="md-pyramid">
            <select
              id="md-pyramid"
              className="form-select"
              value={pyramidLevel}
              onChange={(e) => setPyramidLevel(e.target.value)}
            >
              <option value="">None</option>
              <option value="1">1 — Apex Manual</option>
              <option value="2">2 — Policies</option>
              <option value="3">3 — Procedures</option>
              <option value="4">4 — Work Instructions &amp; OCP</option>
              <option value="5">5 — Formats &amp; Records</option>
            </select>
          </FormField>
        ) : null}

        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Active
        </label>
      </div>
    </Modal>
  );
}
