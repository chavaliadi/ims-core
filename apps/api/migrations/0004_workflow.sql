-- Up Migration

CREATE TABLE approval_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('NEW', 'AMENDMENT', 'DELETION')),
  document_id BIGINT NOT NULL REFERENCES documents(id) ON DELETE RESTRICT,
  revision_id BIGINT NOT NULL,
  file_id UUID NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('PENDING_HOD', 'PENDING_MR', 'PENDING_IMS', 'APPROVED', 'REJECTED')),
  reason TEXT,
  requested_by BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  closed_at TIMESTAMPTZ,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT approval_requests_revision_document_fk
    FOREIGN KEY (revision_id, document_id)
    REFERENCES document_revisions(id, document_id) ON DELETE RESTRICT,
  CONSTRAINT approval_requests_reason_check
    CHECK (type = 'NEW' OR length(btrim(coalesce(reason, ''))) > 0)
);

CREATE TABLE approval_actions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  request_id BIGINT NOT NULL REFERENCES approval_requests(id) ON DELETE RESTRICT,
  level TEXT NOT NULL CHECK (level IN ('HOD', 'MR', 'IMS_ADMIN')),
  decision TEXT NOT NULL CHECK (decision IN ('APPROVE', 'REJECT')),
  actor_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT approval_actions_remarks_check
    CHECK (decision = 'APPROVE' OR length(btrim(coalesce(remarks, ''))) > 0),
  UNIQUE (request_id, level)
);

CREATE TABLE notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  request_id BIGINT REFERENCES approval_requests(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_approval_requests_one_open
  ON approval_requests (document_id)
  WHERE status IN ('PENDING_HOD', 'PENDING_MR', 'PENDING_IMS');

CREATE INDEX idx_approval_requests_inbox
  ON approval_requests (status, created_at);

CREATE INDEX idx_approval_requests_mine
  ON approval_requests (requested_by, created_at DESC);

CREATE INDEX idx_notifications_unread
  ON notifications (user_id, created_at DESC)
  WHERE read_at IS NULL;

-- Down Migration

DROP INDEX IF EXISTS idx_notifications_unread;
DROP INDEX IF EXISTS idx_approval_requests_mine;
DROP INDEX IF EXISTS idx_approval_requests_inbox;
DROP INDEX IF EXISTS idx_approval_requests_one_open;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS approval_actions;
DROP TABLE IF EXISTS approval_requests;
