-- Up Migration

CREATE TABLE iso_clauses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE iso_clause_sections (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  iso_clause_id BIGINT NOT NULL REFERENCES iso_clauses(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (iso_clause_id, code)
);

CREATE TABLE iso_clause_sub_sections (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  iso_clause_section_id BIGINT NOT NULL REFERENCES iso_clause_sections(id) ON DELETE RESTRICT,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (iso_clause_section_id, code)
);

-- Down Migration

DROP TABLE IF EXISTS iso_clause_sub_sections;
DROP TABLE IF EXISTS iso_clause_sections;
DROP TABLE IF EXISTS iso_clauses;
