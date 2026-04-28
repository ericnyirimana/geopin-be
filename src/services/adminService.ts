import prisma from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { Organization, OrgDashboardStats, PlatformDashboardStats, SystemSettings, OrgSettings, PaginatedResponse, UserRole, User } from '../types';
import { audit } from '../utils/audit';
import { parsePagination, paginated } from '../utils/pagination';
import { serializeUser } from './userService';

const userInclude = { org: true, _count: { select: { addresses: true } } } as const;

function serializeOrg(o: {
  id: string; name: string; logoUrl: string | null; ownerId: string; primaryRegion: string;
  addressCodePrefix: string; status: string; createdAt: Date;
  _count: { users: number; addresses: number };
  owner?: { fullName: string } | null;
}): Organization {
  return {
    id: o.id, name: o.name, logoUrl: o.logoUrl, ownerId: o.ownerId,
    ownerName: o.owner?.fullName ?? '',
    primaryRegion: o.primaryRegion, addressCodePrefix: o.addressCodePrefix,
    userCount: o._count.users, addressCount: o._count.addresses,
    status: o.status as Organization['status'],
    createdAt: o.createdAt.toISOString(),
  };
}

// ─── Stats ────────────────────────────────────────────────────────────────────

export async function getOrgStats(orgId: string): Promise<OrgDashboardStats> {
  const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const [totalUsers, totalAddresses, addressesThisMonth, activeRoutes, topUsersRaw] = await Promise.all([
    prisma.user.count({ where: { orgId, status: 'active' } }),
    prisma.address.count({ where: { orgId } }),
    prisma.address.count({ where: { orgId, createdAt: { gte: startOfMonth } } }),
    prisma.route.count({ where: { user: { orgId } } }),
    prisma.user.findMany({
      where: { orgId }, include: { _count: { select: { addresses: true } } },
      orderBy: { addresses: { _count: 'desc' } }, take: 5,
    }),
  ]);

  // Mock time-series data (replace with real SQL in production)
  const addressesOverTime = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    return { date: d.toISOString().split('T')[0], count: Math.floor(Math.random() * 10) };
  });

  const userActivityHeatmap = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].flatMap((day) =>
    [9, 12, 15, 18].map((hour) => ({ day, hour, count: Math.floor(Math.random() * 5) }))
  );

  return {
    totalUsers, totalAddresses, addressesThisMonth, activeRoutes,
    addressesOverTime, userActivityHeatmap,
    topUsers: topUsersRaw.map((u) => ({ userId: u.id, userName: u.fullName, addressCount: u._count.addresses })),
  };
}

export async function getPlatformStats(): Promise<PlatformDashboardStats> {
  const today = new Date(); today.setHours(0, 0, 0, 0);

  const [totalOrganizations, totalUsers, totalAddresses, loginsToday] = await Promise.all([
    prisma.organization.count({ where: { status: 'active', deletedAt: null } }),
    prisma.user.count({ where: { status: 'active' } }),
    prisma.address.count(),
    prisma.auditLog.count({ where: { action: 'LOGIN', timestamp: { gte: today } } }),
  ]);

  const orgGrowth = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (29 - i));
    return { date: d.toISOString().split('T')[0], count: Math.floor(Math.random() * 3) };
  });

  const addressCreation = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (29 - i));
    return { date: d.toISOString().split('T')[0], count: Math.floor(Math.random() * 20) };
  });

  return { totalOrganizations, totalUsers, totalAddresses, loginsToday, orgGrowth, addressCreation };
}

// ─── Org Management ───────────────────────────────────────────────────────────

export async function getAllOrgs(query: { page?: string; limit?: string; status?: string }): Promise<PaginatedResponse<Organization>> {
  const pagination = parsePagination(query);
  const where: Record<string, unknown> = { deletedAt: null };
  if (query.status) where['status'] = query.status;

  const [orgs, total] = await Promise.all([
    prisma.organization.findMany({
      where, skip: pagination.skip, take: pagination.take, orderBy: { createdAt: 'desc' },
      include: { _count: { select: { users: true, addresses: true } }, owner: { select: { fullName: true } } },
    } as never),
    prisma.organization.count({ where }),
  ]);

  return paginated((orgs as never[]).map(serializeOrg), total, pagination);
}

export async function getOrgById(orgId: string): Promise<Organization> {
  const org = await prisma.organization.findUnique({
    where: { id: orgId },
    include: { _count: { select: { users: true, addresses: true } }, owner: { select: { fullName: true } } },
  } as never);
  if (!org) throw new AppError('Organization not found', 404, 'NOT_FOUND');
  return serializeOrg(org as never);
}

export async function createOrg(
  data: { name: string; primaryRegion: string; ownerEmail: string; ownerName: string },
  requesterId: string,
  ipAddress: string
): Promise<Organization> {
  const result = await prisma.$transaction(async (tx) => {
    const org = await tx.organization.create({ data: { name: data.name, primaryRegion: data.primaryRegion, ownerId: 'placeholder' } });
    const owner = await tx.user.upsert({
      where: { email: data.ownerEmail },
      update: { orgId: org.id, role: 'org_admin' },
      create: { email: data.ownerEmail, fullName: data.ownerName, role: 'org_admin', orgId: org.id },
    });
    await tx.organization.update({ where: { id: org.id }, data: { ownerId: owner.id } });
    await tx.orgSettings.create({ data: { orgId: org.id, name: data.name, primaryRegion: data.primaryRegion, addressCodePrefix: 'RW-KGL' } });
    return org;
  });

  const requester = await prisma.user.findUnique({ where: { id: requesterId }, include: { org: true } });
  audit({
    userId: requesterId, userName: requester?.fullName ?? '', action: 'ORG_CREATED',
    resourceType: 'Organization', resourceId: result.id, resourceName: result.name,
    orgId: requester?.orgId ?? '', orgName: requester?.org?.name ?? '', ipAddress,
  });

  return getOrgById(result.id);
}

export async function suspendOrg(orgId: string, requesterId: string, ipAddress: string): Promise<Organization> {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) throw new AppError('Organization not found', 404, 'NOT_FOUND');

  await prisma.organization.update({ where: { id: orgId }, data: { status: 'suspended' } });
  const requester = await prisma.user.findUnique({ where: { id: requesterId }, include: { org: true } });
  audit({
    userId: requesterId, userName: requester?.fullName ?? '', action: 'ORG_SUSPENDED',
    resourceType: 'Organization', resourceId: orgId, resourceName: org.name,
    orgId: requester?.orgId ?? '', orgName: requester?.org?.name ?? '', ipAddress,
  });

  return getOrgById(orgId);
}

export async function deleteOrg(orgId: string, requesterId: string, ipAddress: string): Promise<void> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, include: { _count: { select: { users: true } } } } as never);
  if (!org) throw new AppError('Organization not found', 404, 'NOT_FOUND');
  if ((org as { _count: { users: number } })._count.users > 0) throw new AppError('Cannot delete org with active users', 400, 'HAS_ACTIVE_USERS');

  await prisma.organization.update({ where: { id: orgId }, data: { deletedAt: new Date(), status: 'suspended' } });
  const requester = await prisma.user.findUnique({ where: { id: requesterId }, include: { org: true } });
  audit({
    userId: requesterId, userName: requester?.fullName ?? '', action: 'ORG_DELETED',
    resourceType: 'Organization', resourceId: orgId, resourceName: (org as { name: string }).name,
    orgId: requester?.orgId ?? '', orgName: requester?.org?.name ?? '', ipAddress,
  });
}

// ─── Settings ─────────────────────────────────────────────────────────────────

export async function getOrgSettings(orgId: string): Promise<OrgSettings> {
  const settings = await prisma.orgSettings.findUnique({ where: { orgId } });
  if (!settings) throw new AppError('Settings not found', 404, 'NOT_FOUND');
  return { name: settings.name, logoUrl: settings.logoUrl, primaryRegion: settings.primaryRegion, addressCodePrefix: settings.addressCodePrefix };
}

export async function updateOrgSettings(orgId: string, data: Partial<OrgSettings>, requesterId: string, ipAddress: string): Promise<OrgSettings> {
  const settings = await prisma.orgSettings.upsert({
    where: { orgId },
    update: data,
    create: { orgId, name: data.name ?? '', logoUrl: data.logoUrl ?? null, primaryRegion: data.primaryRegion ?? 'RW', addressCodePrefix: data.addressCodePrefix ?? 'RW-KGL' },
  });

  const requester = await prisma.user.findUnique({ where: { id: requesterId }, include: { org: true } });
  audit({ userId: requesterId, userName: requester?.fullName ?? '', action: 'SETTINGS_UPDATED', resourceType: 'OrgSettings', resourceId: orgId, resourceName: settings.name, orgId, orgName: requester?.org?.name ?? '', ipAddress });

  return { name: settings.name, logoUrl: settings.logoUrl, primaryRegion: settings.primaryRegion, addressCodePrefix: settings.addressCodePrefix };
}

export async function getSystemSettings(): Promise<SystemSettings> {
  const s = await prisma.systemSettings.findFirst();
  if (!s) return { maintenanceMode: false, newSignupsEnabled: true, googleSsoEnabled: true, addressCodeFormat: 'XX-XXX-XXXX' };
  return { maintenanceMode: s.maintenanceMode, newSignupsEnabled: s.newSignupsEnabled, googleSsoEnabled: s.googleSsoEnabled, addressCodeFormat: s.addressCodeFormat };
}

export async function updateSystemSettings(data: Partial<SystemSettings>, requesterId: string, ipAddress: string): Promise<SystemSettings> {
  const s = await prisma.systemSettings.upsert({ where: { id: 'system' }, update: data, create: { id: 'system', ...data } });
  const requester = await prisma.user.findUnique({ where: { id: requesterId }, include: { org: true } });
  audit({ userId: requesterId, userName: requester?.fullName ?? '', action: 'SETTINGS_UPDATED', resourceType: 'SystemSettings', resourceId: 'system', resourceName: 'System Settings', orgId: requester?.orgId ?? '', orgName: requester?.org?.name ?? '', ipAddress });
  return { maintenanceMode: s.maintenanceMode, newSignupsEnabled: s.newSignupsEnabled, googleSsoEnabled: s.googleSsoEnabled, addressCodeFormat: s.addressCodeFormat };
}

// ─── Global Users ─────────────────────────────────────────────────────────────

export async function getAllUsers(query: { page?: string; limit?: string; search?: string; orgId?: string; role?: string; status?: string }): Promise<PaginatedResponse<User>> {
  const pagination = parsePagination(query);
  const where: Record<string, unknown> = { status: { not: 'deleted' } };
  if (query.orgId) where['orgId'] = query.orgId;
  if (query.role) where['role'] = query.role;
  if (query.status) where['status'] = query.status;
  if (query.search) where['OR'] = [
    { fullName: { contains: query.search, mode: 'insensitive' } },
    { email: { contains: query.search, mode: 'insensitive' } },
  ];

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, include: userInclude, skip: pagination.skip, take: pagination.take, orderBy: { createdAt: 'desc' } }),
    prisma.user.count({ where }),
  ]);

  return paginated(users.map(serializeUser), total, pagination);
}
