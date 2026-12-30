import { z } from 'zod';
import { APPROVER_LEVELS, ROLES } from './enums.js';
import { positiveIntIdSchema } from './common.schema.js';

export const devLoginBodySchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(254),
});

export type DevLoginBody = z.infer<typeof devLoginBodySchema>;

export const authLoginQuerySchema = z.strictObject({
  returnTo: z
    .string()
    .trim()
    .max(500)
    .refine(
      (value) => value.startsWith('/') && !value.startsWith('//') && !value.includes('\\'),
      'returnTo must be a relative path',
    )
    .optional(),
});

export type AuthLoginQuery = z.infer<typeof authLoginQuerySchema>;

export const userAssignmentDtoSchema = z.strictObject({
  sectionId: positiveIntIdSchema,
  sectionCode: z.string(),
  sectionName: z.string(),
  departmentId: positiveIntIdSchema,
  departmentCode: z.string(),
  departmentName: z.string(),
  divisionId: positiveIntIdSchema,
  divisionCode: z.string(),
  divisionName: z.string(),
});

export type UserAssignmentDto = z.infer<typeof userAssignmentDtoSchema>;

export const userApproverScopeDtoSchema = z.strictObject({
  level: z.enum(APPROVER_LEVELS),
  divisionId: positiveIntIdSchema,
  divisionCode: z.string(),
  departmentId: positiveIntIdSchema.nullable(),
  departmentCode: z.string().nullable(),
});

export type UserApproverScopeDto = z.infer<typeof userApproverScopeDtoSchema>;

export const currentUserSchema = z.strictObject({
  id: positiveIntIdSchema,
  email: z.string(),
  fullName: z.string(),
  employeeCode: z.string().nullable(),
  isActive: z.boolean(),
  roles: z.array(z.enum(ROLES)),
  assignments: z.array(userAssignmentDtoSchema),
  approverScopes: z.array(userApproverScopeDtoSchema),
});

export type CurrentUser = z.infer<typeof currentUserSchema>;
