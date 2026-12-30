import type { ExpressionBuilder, SqlBool } from 'kysely';
import type { CurrentUser } from '@ims/shared';
import type { Database } from '../db/types.js';

export function isImsAdmin(user: CurrentUser): boolean {
  return user.roles.includes('IMS_ADMIN');
}

export function userAssignedSectionIds(user: CurrentUser): number[] {
  return user.assignments.map((assignment) => assignment.sectionId);
}

export function userScopedDivisionIds(user: CurrentUser): number[] {
  const ids = new Set<number>();
  for (const assignment of user.assignments) {
    ids.add(assignment.divisionId);
  }
  for (const scope of user.approverScopes) {
    ids.add(scope.divisionId);
  }
  return Array.from(ids);
}

export function isUserAssignedToSection(user: CurrentUser, sectionId: number): boolean {
  return user.assignments.some((assignment) => assignment.sectionId === sectionId);
}

export function isMappedHod(user: CurrentUser, divisionId: number, departmentId: number): boolean {
  return (
    user.roles.includes('HOD') &&
    user.approverScopes.some(
      (scope) =>
        scope.level === 'HOD' &&
        scope.divisionId === divisionId &&
        scope.departmentId === departmentId,
    )
  );
}

export function isMappedMr(user: CurrentUser, divisionId: number): boolean {
  return (
    user.roles.includes('MR') &&
    user.approverScopes.some((scope) => scope.level === 'MR' && scope.divisionId === divisionId)
  );
}

export function canSeeUnpublishedOrg(
  user: CurrentUser,
  ownerId: number,
  divisionId: number,
  departmentId: number,
): boolean {
  if (isImsAdmin(user)) return true;
  if (ownerId === user.id) return true;
  if (isMappedHod(user, divisionId, departmentId)) return true;
  if (isMappedMr(user, divisionId)) return true;
  return false;
}

export function buildUnpublishedVisibilityExpr(
  eb: ExpressionBuilder<Database, 'documents'>,
  user: CurrentUser,
  ownerColumn: 'documents.created_by',
) {
  if (isImsAdmin(user)) {
    return eb.val(true);
  }

  const conditions: Array<ReturnType<typeof eb.val<boolean>> | ReturnType<typeof eb.and>> = [
    eb(ownerColumn, '=', String(user.id)),
  ];

  const hodScopes = user.roles.includes('HOD')
    ? user.approverScopes.filter((s) => s.level === 'HOD' && s.departmentId !== null)
    : [];
  const mrScopes = user.roles.includes('MR')
    ? user.approverScopes.filter((s) => s.level === 'MR')
    : [];

  for (const scope of hodScopes) {
    conditions.push(
      eb.and([
        eb('documents.division_id', '=', String(scope.divisionId)),
        eb('documents.department_id', '=', String(scope.departmentId as number)),
      ]),
    );
  }

  for (const scope of mrScopes) {
    conditions.push(eb('documents.division_id', '=', String(scope.divisionId)));
  }

  return eb.or(conditions as Parameters<typeof eb.or>[0]);
}

export function buildDocumentVisibilitySql(
  eb: ExpressionBuilder<Database, 'documents'>,
  user: CurrentUser,
) {
  if (isImsAdmin(user)) {
    return eb.lit<SqlBool>(true);
  }

  return eb.or([
    eb('documents.state', '=', 'PUBLISHED'),
    eb.and([
      eb('documents.state', 'in', ['UNPUBLISHED', 'DELETED']),
      buildUnpublishedVisibilityExpr(eb, user, 'documents.created_by'),
    ]),
  ]);
}

export function buildRevisionVisibilitySql(
  eb: ExpressionBuilder<Database, 'documents' | 'document_revisions'>,
  user: CurrentUser,
) {
  if (isImsAdmin(user)) {
    return eb.lit<SqlBool>(true);
  }

  const ownerOrApprover: Array<ReturnType<typeof eb.and>> = [
    eb.and([eb('document_revisions.created_by', '=', String(user.id))]),
  ];

  if (user.roles.includes('HOD')) {
    for (const scope of user.approverScopes) {
      if (scope.level === 'HOD' && scope.departmentId !== null) {
        ownerOrApprover.push(
          eb.and([
            eb('documents.division_id', '=', String(scope.divisionId)),
            eb('documents.department_id', '=', String(scope.departmentId)),
          ]),
        );
      }
    }
  }

  if (user.roles.includes('MR')) {
    for (const scope of user.approverScopes) {
      if (scope.level === 'MR') {
        ownerOrApprover.push(eb.and([eb('documents.division_id', '=', String(scope.divisionId))]));
      }
    }
  }

  return eb.or([
    eb('document_revisions.status', 'in', ['APPROVED', 'SUPERSEDED']),
    eb.or(ownerOrApprover),
  ]);
}

export function buildRequestVisibilitySql(
  eb: ExpressionBuilder<Database, 'documents' | 'approval_requests'>,
  user: CurrentUser,
) {
  if (isImsAdmin(user)) {
    return eb.lit<SqlBool>(true);
  }

  const clauses: Array<ReturnType<typeof eb.and>> = [
    eb.and([eb('approval_requests.requested_by', '=', String(user.id))]),
  ];

  if (user.roles.includes('HOD')) {
    for (const scope of user.approverScopes) {
      if (scope.level === 'HOD' && scope.departmentId !== null) {
        clauses.push(
          eb.and([
            eb('documents.division_id', '=', String(scope.divisionId)),
            eb('documents.department_id', '=', String(scope.departmentId)),
          ]),
        );
      }
    }
  }

  if (user.roles.includes('MR')) {
    for (const scope of user.approverScopes) {
      if (scope.level === 'MR') {
        clauses.push(eb.and([eb('documents.division_id', '=', String(scope.divisionId))]));
      }
    }
  }

  return eb.or(clauses);
}
