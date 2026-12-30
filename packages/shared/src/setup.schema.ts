import { z } from 'zod';
import { APPROVER_LEVELS, ROLES } from './enums.js';
import { nonEmptyTrimmedString, positiveIntIdSchema } from './common.schema.js';

export const lookupsQuerySchema = z.strictObject({
  divisionId: positiveIntIdSchema.optional(),
  departmentId: positiveIntIdSchema.optional(),
});

export type LookupsQuery = z.infer<typeof lookupsQuerySchema>;

export const masterListQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  q: z.string().trim().max(120).optional(),
  includeInactive: z
    .preprocess((val) => {
      if (val === 'true' || val === true) return true;
      if (val === 'false' || val === false) return false;
      return val;
    }, z.boolean())
    .optional(),
  divisionId: positiveIntIdSchema.optional(),
  departmentId: positiveIntIdSchema.optional(),
});

export type MasterListQuery = z.infer<typeof masterListQuerySchema>;

export const createDivisionBodySchema = z.strictObject({
  code: nonEmptyTrimmedString(20),
  name: nonEmptyTrimmedString(150),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateDivisionBodySchema = z.strictObject({
  code: nonEmptyTrimmedString(20).optional(),
  name: nonEmptyTrimmedString(150).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createSimpleMasterBodySchema = z.strictObject({
  code: nonEmptyTrimmedString(20),
  name: nonEmptyTrimmedString(150),
  isActive: z.boolean().optional(),
});

export const updateSimpleMasterBodySchema = z.strictObject({
  code: nonEmptyTrimmedString(20).optional(),
  name: nonEmptyTrimmedString(150).optional(),
  isActive: z.boolean().optional(),
});

export const createSectionBodySchema = z.strictObject({
  divisionId: positiveIntIdSchema,
  departmentId: positiveIntIdSchema,
  code: nonEmptyTrimmedString(20),
  name: nonEmptyTrimmedString(150),
  isActive: z.boolean().optional(),
});

export const updateSectionBodySchema = z.strictObject({
  divisionId: positiveIntIdSchema.optional(),
  departmentId: positiveIntIdSchema.optional(),
  code: nonEmptyTrimmedString(20).optional(),
  name: nonEmptyTrimmedString(150).optional(),
  isActive: z.boolean().optional(),
});

export const createCategoryBodySchema = z.strictObject({
  code: nonEmptyTrimmedString(20),
  name: nonEmptyTrimmedString(150),
  pyramidLevel: z.number().int().min(1).max(5).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateCategoryBodySchema = z.strictObject({
  code: nonEmptyTrimmedString(20).optional(),
  name: nonEmptyTrimmedString(150).optional(),
  pyramidLevel: z.number().int().min(1).max(5).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createIsoClauseBodySchema = createSimpleMasterBodySchema;
export const updateIsoClauseBodySchema = updateSimpleMasterBodySchema;
export type CreateIsoClauseBody = z.infer<typeof createIsoClauseBodySchema>;
export type UpdateIsoClauseBody = z.infer<typeof updateIsoClauseBodySchema>;

export const createIsoClauseSectionBodySchema = z.strictObject({
  isoClauseId: positiveIntIdSchema,
  code: nonEmptyTrimmedString(20),
  name: nonEmptyTrimmedString(150),
  isActive: z.boolean().optional(),
});

export const updateIsoClauseSectionBodySchema = z.strictObject({
  isoClauseId: positiveIntIdSchema.optional(),
  code: nonEmptyTrimmedString(20).optional(),
  name: nonEmptyTrimmedString(150).optional(),
  isActive: z.boolean().optional(),
});
export type CreateIsoClauseSectionBody = z.infer<typeof createIsoClauseSectionBodySchema>;
export type UpdateIsoClauseSectionBody = z.infer<typeof updateIsoClauseSectionBodySchema>;

export const createIsoClauseSubSectionBodySchema = z.strictObject({
  isoClauseSectionId: positiveIntIdSchema,
  code: nonEmptyTrimmedString(20),
  name: nonEmptyTrimmedString(150),
  isActive: z.boolean().optional(),
});

export const updateIsoClauseSubSectionBodySchema = z.strictObject({
  isoClauseSectionId: positiveIntIdSchema.optional(),
  code: nonEmptyTrimmedString(20).optional(),
  name: nonEmptyTrimmedString(150).optional(),
  isActive: z.boolean().optional(),
});
export type CreateIsoClauseSubSectionBody = z.infer<typeof createIsoClauseSubSectionBodySchema>;
export type UpdateIsoClauseSubSectionBody = z.infer<typeof updateIsoClauseSubSectionBodySchema>;

export const createUserBodySchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(254),
  fullName: nonEmptyTrimmedString(150),
  employeeCode: z.string().trim().min(1).max(40).nullable().optional(),
  isActive: z.boolean().optional(),
  roles: z.array(z.enum(ROLES)).min(1),
  sectionIds: z.array(positiveIntIdSchema).default([]),
});

export type CreateUserBody = z.infer<typeof createUserBodySchema>;

export const updateUserBodySchema = z.strictObject({
  email: z.email().trim().toLowerCase().max(254).optional(),
  fullName: nonEmptyTrimmedString(150).optional(),
  employeeCode: z.string().trim().min(1).max(40).nullable().optional(),
  isActive: z.boolean().optional(),
  roles: z.array(z.enum(ROLES)).min(1).optional(),
  sectionIds: z.array(positiveIntIdSchema).optional(),
});

export type UpdateUserBody = z.infer<typeof updateUserBodySchema>;

export const createApproverMappingBodySchema = z
  .strictObject({
    level: z.enum(APPROVER_LEVELS),
    userId: positiveIntIdSchema,
    divisionId: positiveIntIdSchema,
    departmentId: positiveIntIdSchema.nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.level === 'HOD' && (val.departmentId === undefined || val.departmentId === null)) {
      ctx.addIssue({
        code: 'custom',
        path: ['departmentId'],
        message: 'departmentId is required for HOD mappings',
      });
    }
    if (val.level === 'MR' && val.departmentId !== undefined && val.departmentId !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['departmentId'],
        message: 'departmentId must be omitted for MR mappings',
      });
    }
  });

export type CreateApproverMappingBody = z.infer<typeof createApproverMappingBodySchema>;

export const approverMappingQuerySchema = z.strictObject({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  level: z.enum(APPROVER_LEVELS).optional(),
  divisionId: positiveIntIdSchema.optional(),
  departmentId: positiveIntIdSchema.optional(),
  includeInactive: z
    .preprocess((val) => {
      if (val === 'true' || val === true) return true;
      if (val === 'false' || val === false) return false;
      return val;
    }, z.boolean())
    .optional(),
});

export type ApproverMappingQuery = z.infer<typeof approverMappingQuerySchema>;

export interface DivisionDto {
  id: number;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface DepartmentDto {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface SectionDto {
  id: number;
  divisionId: number;
  divisionCode: string;
  divisionName: string;
  departmentId: number;
  departmentCode: string;
  departmentName: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface StandardDto {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface CategoryDto {
  id: number;
  code: string;
  name: string;
  pyramidLevel: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface IsoClauseDto {
  id: number;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface IsoClauseSectionDto {
  id: number;
  isoClauseId: number;
  isoClauseCode: string;
  isoClauseName: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface IsoClauseSubSectionDto {
  id: number;
  isoClauseSectionId: number;
  isoClauseCode: string;
  isoClauseSectionCode: string;
  isoClauseSectionName: string;
  code: string;
  name: string;
  isActive: boolean;
  createdAt: string;
}

export interface LookupsResponseDto {
  divisions: Array<{ id: number; code: string; name: string }>;
  departments: Array<{ id: number; code: string; name: string }>;
  sections: Array<{
    id: number;
    divisionId: number;
    departmentId: number;
    code: string;
    name: string;
  }>;
  standards: Array<{ id: number; code: string; name: string }>;
  categories: Array<{
    id: number;
    code: string;
    name: string;
    pyramidLevel: number | null;
  }>;
  isoClauses: Array<{ id: number; code: string; name: string }>;
  isoClauseSections: Array<{
    id: number;
    code: string;
    name: string;
    isoClauseCode: string;
  }>;
}

export interface AdminUserDto {
  id: number;
  email: string;
  fullName: string;
  employeeCode: string | null;
  isActive: boolean;
  roles: (typeof ROLES)[number][];
  sectionIds: number[];
  assignments: Array<{
    sectionId: number;
    divisionCode: string;
    departmentCode: string;
    sectionCode: string;
    sectionName: string;
  }>;
  createdAt: string;
}

export interface ApproverMappingDto {
  id: number;
  level: (typeof APPROVER_LEVELS)[number];
  userId: number;
  userName: string;
  userEmail: string;
  divisionId: number;
  divisionCode: string;
  divisionName: string;
  departmentId: number | null;
  departmentCode: string | null;
  departmentName: string | null;
  isActive: boolean;
  createdAt: string;
}
