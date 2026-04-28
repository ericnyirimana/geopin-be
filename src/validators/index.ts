import { z } from 'zod';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const signupSchema = z.object({
  fullName: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(72),
  orgId: z.string().uuid('Invalid organization ID'),
});

export const googleLoginSchema = z.object({
  googleToken: z.string().min(1),
});

export const googleSignupSchema = z.object({
  googleToken: z.string().min(1),
  orgId: z.string().uuid('Invalid organization ID'),
});

export const acceptInviteSchema = z.object({
  email: z.string().email(),
  fullName: z.string().min(2).max(100),
  password: z.string().min(8).max(72),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8).max(72),
});

// ─── Addresses ────────────────────────────────────────────────────────────────

export const createAddressSchema = z.object({
  name: z.string().min(1).max(100),
  category: z.enum(['home', 'office', 'delivery_point', 'other']),
  description: z.string().max(500).default(''),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isPublic: z.boolean().default(false),
});

export const updateAddressSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  category: z.enum(['home', 'office', 'delivery_point', 'other']).optional(),
  description: z.string().max(500).optional(),
  isPublic: z.boolean().optional(),
});

export const addressQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().optional(),
  category: z.enum(['home', 'office', 'delivery_point', 'other']).optional(),
  userId: z.string().uuid().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  scope: z.enum(['org']).optional(),
});

// ─── Routes ───────────────────────────────────────────────────────────────────

export const saveRouteSchema = z.object({
  name: z.string().max(100).default(''),
  originLat: z.number(),
  originLng: z.number(),
  originName: z.string(),
  destinationId: z.string().uuid(),
  destinationName: z.string(),
  coordinates: z.array(z.tuple([z.number(), z.number()])),
  distanceKm: z.number(),
  estimatedMinutes: z.number().int(),
  qualityScore: z.number().int().min(0).max(100),
});

// ─── Users ────────────────────────────────────────────────────────────────────

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  avatarUrl: z.string().url().nullable().optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(72),
});

// ─── Org User Management ──────────────────────────────────────────────────────

export const inviteUserSchema = z.object({
  email: z.string().email(),
  role: z.enum(['org_admin', 'end_user']),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(['super_admin', 'org_admin', 'end_user']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

export const orgUserQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  search: z.string().optional(),
  role: z.enum(['super_admin', 'org_admin', 'end_user']).optional(),
  status: z.enum(['active', 'suspended']).optional(),
});

// ─── Organization ─────────────────────────────────────────────────────────────

export const createOrgSchema = z.object({
  name: z.string().min(2).max(100),
  primaryRegion: z.string().min(2).max(10),
  ownerEmail: z.string().email(),
  ownerName: z.string().min(2).max(100),
});

export const updateOrgSettingsSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  logoUrl: z.string().url().nullable().optional(),
  primaryRegion: z.string().optional(),
  addressCodePrefix: z.string().regex(/^[A-Z]{2}-[A-Z]{2,4}$/, 'Format must be XX-XXX or XX-XXXX').optional(),
});

// ─── System Settings ──────────────────────────────────────────────────────────

export const updateSystemSettingsSchema = z.object({
  maintenanceMode: z.boolean().optional(),
  newSignupsEnabled: z.boolean().optional(),
  googleSsoEnabled: z.boolean().optional(),
  addressCodeFormat: z.string().optional(),
});

// ─── Search ───────────────────────────────────────────────────────────────────

export const searchQuerySchema = z.object({
  q: z.string().min(2, 'Query must be at least 2 characters'),
});

// ─── Audit ────────────────────────────────────────────────────────────────────

export const auditQuerySchema = z.object({
  page: z.string().optional(),
  limit: z.string().optional(),
  userId: z.string().optional(),
  action: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  orgId: z.string().optional(),
});
