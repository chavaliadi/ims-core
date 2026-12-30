-- Up Migration

CREATE TABLE files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_key TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256 CHAR(64) NOT NULL,
  uploaded_by BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE documents (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  base_code TEXT NOT NULL UNIQUE,
  division_id BIGINT NOT NULL,
  department_id BIGINT NOT NULL,
  section_id BIGINT NOT NULL,
  standard_id BIGINT NOT NULL REFERENCES standards(id) ON DELETE RESTRICT,
  category_id BIGINT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  doc_no INTEGER NOT NULL CHECK (doc_no > 0),
  state TEXT NOT NULL CHECK (state IN ('UNPUBLISHED', 'PUBLISHED', 'DELETED')),
  current_revision_id BIGINT,
  created_by BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  deleted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT documents_section_org_fk
    FOREIGN KEY (section_id, division_id, department_id)
    REFERENCES sections(id, division_id, department_id) ON DELETE RESTRICT,
  CONSTRAINT documents_deleted_at_check
    CHECK ((state = 'DELETED') = (deleted_at IS NOT NULL)),
  UNIQUE (section_id, standard_id, category_id, doc_no)
);

CREATE TABLE document_revisions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  document_id BIGINT NOT NULL REFERENCES documents(id) ON DELETE RESTRICT,
  issue_no SMALLINT NOT NULL CHECK (issue_no > 0),
  revision_no SMALLINT NOT NULL CHECK (revision_no > 0),
  document_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  file_id UUID NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
  change_summary TEXT,
  status TEXT NOT NULL CHECK (status IN ('DRAFT', 'IN_REVIEW', 'REJECTED', 'APPROVED', 'SUPERSEDED')),
  effective_date DATE,
  created_by BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (document_id, issue_no, revision_no),
  UNIQUE (id, document_id)
);

ALTER TABLE documents
  ADD CONSTRAINT documents_current_revision_fk
  FOREIGN KEY (current_revision_id, id)
  REFERENCES document_revisions(id, document_id) ON DELETE RESTRICT;

CREATE TABLE document_counters (
  section_id BIGINT NOT NULL REFERENCES sections(id) ON DELETE RESTRICT,
  standard_id BIGINT NOT NULL REFERENCES standards(id) ON DELETE RESTRICT,
  category_id BIGINT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  last_no INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (section_id, standard_id, category_id)
);

CREATE INDEX idx_documents_state_org
  ON documents (state, division_id, department_id, section_id, category_id);

CREATE INDEX idx_documents_category_state
  ON documents (category_id, state);

CREATE INDEX idx_document_revisions_code_trgm
  ON document_revisions USING GIN (document_code gin_trgm_ops);

CREATE INDEX idx_document_revisions_title_trgm
  ON document_revisions USING GIN (title gin_trgm_ops);

CREATE UNIQUE INDEX idx_document_revisions_one_unfinished
  ON document_revisions (document_id)
  WHERE status IN ('DRAFT', 'IN_REVIEW', 'REJECTED');

-- Down Migration

DROP INDEX IF EXISTS idx_document_revisions_one_unfinished;
DROP INDEX IF EXISTS idx_document_revisions_title_trgm;
DROP INDEX IF EXISTS idx_document_revisions_code_trgm;
DROP INDEX IF EXISTS idx_documents_category_state;
DROP INDEX IF EXISTS idx_documents_state_org;
DROP TABLE IF EXISTS document_counters;
ALTER TABLE documents DROP CONSTRAINT IF EXISTS documents_current_revision_fk;
DROP TABLE IF EXISTS document_revisions;
DROP TABLE IF EXISTS documents;
DROP TABLE IF EXISTS files;
