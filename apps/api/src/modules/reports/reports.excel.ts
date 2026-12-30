import type { Writable } from 'node:stream';
import ExcelJS from 'exceljs';
import type {
  ApprovedReportRowDto,
  DeletedReportRowDto,
  PendingReportRowDto,
  ReportType,
} from '@ims/shared';

function asSafeText(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function formatDateCell(iso: string | null): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export async function writeReportExcel(
  type: ReportType,
  rows: ApprovedReportRowDto[] | PendingReportRowDto[] | DeletedReportRowDto[],
  output: Writable,
): Promise<void> {
  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: output,
    useStyles: true,
    useSharedStrings: true,
  });

  const sheetTitle =
    type === 'approved'
      ? 'Approved Documents'
      : type === 'pending'
        ? 'Pending Requests'
        : 'Deleted Documents';

  const sheet = workbook.addWorksheet(sheetTitle);

  if (type === 'approved') {
    sheet.columns = [
      { header: 'Document ID', key: 'documentCode', width: 30, style: { numFmt: '@' } },
      { header: 'Title', key: 'title', width: 40, style: { numFmt: '@' } },
      { header: 'Division', key: 'divisionName', width: 20, style: { numFmt: '@' } },
      { header: 'Department', key: 'departmentName', width: 24, style: { numFmt: '@' } },
      { header: 'Section', key: 'sectionName', width: 22, style: { numFmt: '@' } },
      { header: 'Standard', key: 'standardCode', width: 12, style: { numFmt: '@' } },
      { header: 'Category', key: 'categoryName', width: 26, style: { numFmt: '@' } },
      { header: 'Effective Date', key: 'effectiveDate', width: 16, style: { numFmt: '@' } },
      { header: 'Approved At (IST)', key: 'approvedAt', width: 22, style: { numFmt: '@' } },
    ];
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.commit();
    for (const r of rows as ApprovedReportRowDto[]) {
      const row = sheet.addRow([
        asSafeText(r.documentCode),
        asSafeText(r.title),
        asSafeText(r.divisionName),
        asSafeText(r.departmentName),
        asSafeText(r.sectionName),
        asSafeText(r.standardCode),
        asSafeText(r.categoryName),
        asSafeText(r.effectiveDate),
        asSafeText(formatDateCell(r.approvedAt)),
      ]);
      row.commit();
    }
  } else if (type === 'pending') {
    sheet.columns = [
      { header: 'Request ID', key: 'requestId', width: 12, style: { numFmt: '@' } },
      { header: 'Document ID', key: 'documentCode', width: 30, style: { numFmt: '@' } },
      { header: 'Title', key: 'title', width: 40, style: { numFmt: '@' } },
      { header: 'Type', key: 'requestType', width: 14, style: { numFmt: '@' } },
      { header: 'Status', key: 'status', width: 16, style: { numFmt: '@' } },
      { header: 'Division', key: 'divisionName', width: 20, style: { numFmt: '@' } },
      { header: 'Department', key: 'departmentName', width: 24, style: { numFmt: '@' } },
      { header: 'Section', key: 'sectionName', width: 22, style: { numFmt: '@' } },
      { header: 'Category', key: 'categoryName', width: 26, style: { numFmt: '@' } },
      { header: 'Requested By', key: 'requestedByName', width: 24, style: { numFmt: '@' } },
      { header: 'Created At (IST)', key: 'createdAt', width: 22, style: { numFmt: '@' } },
    ];
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.commit();
    for (const r of rows as PendingReportRowDto[]) {
      const row = sheet.addRow([
        asSafeText(r.requestId),
        asSafeText(r.documentCode),
        asSafeText(r.title),
        asSafeText(r.requestType),
        asSafeText(r.status),
        asSafeText(r.divisionName),
        asSafeText(r.departmentName),
        asSafeText(r.sectionName),
        asSafeText(r.categoryName),
        asSafeText(r.requestedByName),
        asSafeText(formatDateCell(r.createdAt)),
      ]);
      row.commit();
    }
  } else {
    sheet.columns = [
      { header: 'Document ID', key: 'documentCode', width: 30, style: { numFmt: '@' } },
      { header: 'Title', key: 'title', width: 40, style: { numFmt: '@' } },
      { header: 'Division', key: 'divisionName', width: 20, style: { numFmt: '@' } },
      { header: 'Department', key: 'departmentName', width: 24, style: { numFmt: '@' } },
      { header: 'Section', key: 'sectionName', width: 22, style: { numFmt: '@' } },
      { header: 'Standard', key: 'standardCode', width: 12, style: { numFmt: '@' } },
      { header: 'Category', key: 'categoryName', width: 26, style: { numFmt: '@' } },
      { header: 'Deleted At (IST)', key: 'deletedAt', width: 22, style: { numFmt: '@' } },
      { header: 'Reason', key: 'reason', width: 40, style: { numFmt: '@' } },
    ];
    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.commit();
    for (const r of rows as DeletedReportRowDto[]) {
      const row = sheet.addRow([
        asSafeText(r.documentCode),
        asSafeText(r.title),
        asSafeText(r.divisionName),
        asSafeText(r.departmentName),
        asSafeText(r.sectionName),
        asSafeText(r.standardCode),
        asSafeText(r.categoryName),
        asSafeText(formatDateCell(r.deletedAt)),
        asSafeText(r.reason),
      ]);
      row.commit();
    }
  }

  sheet.commit();
  await workbook.commit();
}
