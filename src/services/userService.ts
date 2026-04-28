import bcrypt from 'bcryptjs';
import prisma from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { User, UserRole, PaginatedResponse } from '../types';
import { audit } from '../utils/audit';
import { parsePagination, paginated } from '../utils/pagination';
import { sendEmail, orgInviteEmail } from '../utils/email';
import { signAccessToken } from './authService';
import { config } from '../config/env';
import crypto from 'crypto';

export function serializeUser(u: {
  id: string; email: string; fullName: string; role: string; orgId: string;
  avatarUrl: string | null; status: string; lastActive: Date; createdAt: Date;
  org: { name: string }; _count: { addresses: number };
}): User {
  return {
    id: u.id, email: u.email, fullName: u.fullName, role: u.role as UserRole,
    orgId: u.orgId, orgName: u.org.name, avatarUrl: u.avatarUrl,
    status: u.status as User['status'], addressCount: u._count.addresses,
    lastActive: u.lastActive.toISOString(), createdAt: u.createdAt.toISOString(),
  };
}

const userInclude = { org: true, _count: { select: { addresses: true } } } as const;

export async function getUserProfile(userId: string): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: userInclude });
  if (!user || user.status === 'deleted') throw new AppError('User not found', 404, 'NOT_FOUND');
  return serializeUser(user);
}

export async function updateUserProfile(
  userId: string,
  requesterId: string,
  requesterRole: UserRole,
  data: { fullName?: string; email?: string; avatarUrl?: string | null }
): Promise<User> {
  const isAdmin = ['super_admin', 'org_admin'].includes(requesterRole);
  if (!isAdmin && requesterId !== userId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  if (data.email) {
    const conflict = await prisma.user.findFirst({ where: { email: data.email, NOT: { id: userId } } });
    if (conflict) throw new AppError('Email already taken', 409, 'EMAIL_TAKEN');
  }

  const user = await prisma.user.update({ where: { id: userId }, data, include: userInclude });
  return serializeUser(user);
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.passwordHash) throw new AppError('User not found', 404, 'NOT_FOUND');

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) throw new AppError('Current password is incorrect', 403, 'WRONG_PASSWORD');

  const hash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash: hash } });
}

export async function deleteUser(
  userId: string,
  requesterId: string,
  requesterRole: UserRole,
  ipAddress: string
): Promise<void> {
  const isAdmin = ['super_admin', 'org_admin'].includes(requesterRole);
  if (!isAdmin && requesterId !== userId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const user = await prisma.user.findUnique({ where: { id: userId }, include: { org: true } });
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  // Soft delete
  await prisma.user.update({
    where: { id: userId },
    data: { status: 'deleted', deletedAt: new Date(), email: `deleted_${userId}@deleted.invalid` },
  });

  audit({
    userId: requesterId, userName: user.fullName, action: 'USER_DELETED',
    resourceType: 'User', resourceId: userId, resourceName: user.fullName,
    orgId: user.orgId, orgName: user.org.name, ipAddress,
  });
}

// ─── Org User Management ──────────────────────────────────────────────────────

export async function getOrgUsers(
  orgId: string,
  requesterRole: UserRole,
  requesterOrgId: string,
  query: { page?: string; limit?: string; search?: string; role?: string; status?: string }
): Promise<PaginatedResponse<User>> {
  if (requesterRole === 'org_admin' && orgId !== requesterOrgId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const pagination = parsePagination(query);
  const where: Record<string, unknown> = { orgId, status: { not: 'deleted' } };
  if (query.search) where['OR'] = [
    { fullName: { contains: query.search, mode: 'insensitive' } },
    { email: { contains: query.search, mode: 'insensitive' } },
  ];
  if (query.role) where['role'] = query.role;
  if (query.status) where['status'] = query.status;

  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, include: userInclude, skip: pagination.skip, take: pagination.take, orderBy: { createdAt: 'desc' } }),
    prisma.user.count({ where }),
  ]);

  return paginated(users.map(serializeUser), total, pagination);
}

export async function inviteUser(
  orgId: string,
  email: string,
  role: string,
  requesterId: string,
  ipAddress: string
): Promise<User> {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) throw new AppError('Organization not found', 404, 'NOT_FOUND');

  const existing = await prisma.user.findFirst({ where: { email, orgId } });
  if (existing) throw new AppError('User already in organization', 409, 'ALREADY_IN_ORG');

  // Create user with temporary password
  const tempPassword = crypto.randomBytes(16).toString('hex');
  const user = await prisma.user.create({
    data: { email, fullName: email.split('@')[0], passwordHash: await bcrypt.hash(tempPassword, 12), role: role as never, orgId },
    include: userInclude,
  });

  const inviter = await prisma.user.findUnique({ where: { id: requesterId } });
  const inviteUrl = `${config.FRONTEND_URL}/accept-invite?email=${encodeURIComponent(email)}`;

  sendEmail({ to: email, subject: `You've been invited to ${org.name} on GeoPin`, html: orgInviteEmail(inviter?.fullName ?? 'Your team', org.name, inviteUrl) })
    .catch(() => null);

  audit({
    userId: requesterId, userName: inviter?.fullName ?? '', action: 'USER_INVITED',
    resourceType: 'User', resourceId: user.id, resourceName: user.email,
    orgId, orgName: org.name, ipAddress,
  });

  return serializeUser(user);
}

export async function updateUserRole(
  userId: string,
  data: { role?: string; status?: string },
  requesterId: string,
  ipAddress: string
): Promise<User> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { org: true, _count: { select: { addresses: true } } } });
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  const updated = await prisma.user.update({ where: { id: userId }, data: data as never, include: userInclude });
  const requester = await prisma.user.findUnique({ where: { id: requesterId } });

  const action = data.status === 'suspended' ? 'USER_SUSPENDED' : 'ROLE_CHANGED';
  audit({
    userId: requesterId, userName: requester?.fullName ?? '', action,
    resourceType: 'User', resourceId: userId, resourceName: user.fullName,
    orgId: user.orgId, orgName: user.org.name, ipAddress,
    details: JSON.stringify(data),
  });

  return serializeUser(updated);
}

export async function removeUserFromOrg(userId: string, requesterId: string, ipAddress: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: { org: true } });
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  if (user.org.ownerId === userId) throw new AppError('Cannot remove the organization owner', 400, 'CANNOT_REMOVE_OWNER');

  await prisma.user.update({ where: { id: userId }, data: { status: 'deleted', deletedAt: new Date() } });
  const requester = await prisma.user.findUnique({ where: { id: requesterId } });
  audit({
    userId: requesterId, userName: requester?.fullName ?? '', action: 'USER_DELETED',
    resourceType: 'User', resourceId: userId, resourceName: user.fullName,
    orgId: user.orgId, orgName: user.org.name, ipAddress,
  });
}

export async function impersonateUser(targetUserId: string, requesterId: string, ipAddress: string): Promise<{ token: string; user: User }> {
  const target = await prisma.user.findUnique({ where: { id: targetUserId }, include: userInclude });
  if (!target) throw new AppError('User not found', 404, 'NOT_FOUND');

  const requester = await prisma.user.findUnique({ where: { id: requesterId }, include: { org: true } });

  audit({
    userId: requesterId, userName: requester?.fullName ?? '', action: 'USER_IMPERSONATED',
    resourceType: 'User', resourceId: targetUserId, resourceName: target.fullName,
    orgId: target.orgId, orgName: target.org.name, ipAddress,
    details: `Super admin ${requester?.email} impersonated user ${target.email}`,
  });

  const token = signAccessToken(target.id, target.role as UserRole, target.orgId);
  return { token, user: serializeUser(target) };
}
