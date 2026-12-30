export interface BaseCodeParts {
  divisionCode: string;
  standardCode: string;
  departmentCode: string;
  sectionCode: string;
  categoryCode: string;
  docNo: number;
}

export function padCodeNumber(value: number): string {
  return String(value).padStart(2, '0');
}

export function buildBaseCode(parts: BaseCodeParts): string {
  return [
    parts.divisionCode,
    parts.standardCode,
    parts.departmentCode,
    parts.sectionCode,
    parts.categoryCode,
    padCodeNumber(parts.docNo),
  ].join('/');
}

export function buildDocumentCode(baseCode: string, issueNo: number, revisionNo: number): string {
  return `${baseCode}/${padCodeNumber(issueNo)}/${padCodeNumber(revisionNo)}`;
}
