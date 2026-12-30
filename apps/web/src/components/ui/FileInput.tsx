import { formatFileSize } from '../../lib/format';

export interface FileInputProps {
  id: string;
  label: string;
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
  required?: boolean;
}

export function FileInput({ id, label, file, onChange, error, required }: FileInputProps) {
  return (
    <div className="form-field">
      <label htmlFor={id} className="form-label">
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <div className="file-input-box">
        <input
          id={id}
          type="file"
          accept=".pdf,.docx,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(event) => onChange(event.target.files?.[0] ?? null)}
        />
        <span className="form-hint">
          {file
            ? `Selected: ${file.name} (${formatFileSize(file.size)})`
            : 'Accepted formats: PDF, DOCX, XLSX (maximum 25 MB).'}
        </span>
      </div>
      {error ? (
        <span className="form-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
