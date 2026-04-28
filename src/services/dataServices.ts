// ─── Audit Service ────────────────────────────────────────────────────────────
import prisma from '../db/prisma';
import { AuditLogEntry, Notification, SearchResult, UserRole, PaginatedResponse } from '../types';
import { AppError } from '../middleware/errorHandler';
import { parsePagination, paginated } from '../utils/pagination';

function serializeAuditLog(a: {
  id: string; timestamp: Date; userId: string; userName: string; action: string;
  resourceType: string; resourceId: string; resourceName: string;
  ipAddress: string; orgId: string; orgName: string; details: string;
}): AuditLogEntry {
  return { ...a, action: a.action as AuditLogEntry['action'], timestamp: a.timestamp.toISOString() };
}

export async function getAuditLogs(
  orgId: string,
  requesterRole: UserRole,
  requesterOrgId: string,
  query: { page?: string; limit?: string; userId?: string; action?: string; dateFrom?: string; dateTo?: string; orgId?: string }
): Promise<PaginatedResponse<AuditLogEntry>> {
  if (requesterRole === 'org_admin' && orgId !== requesterOrgId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const pagination = parsePagination(query);
  const where: Record<string, unknown> = {};

  if (requesterRole !== 'super_admin') {
    where['orgId'] = orgId;
  } else if (query.orgId) {
    where['orgId'] = query.orgId;
  }

  if (query.userId) where['userId'] = query.userId;
  if (query.action) where['action'] = query.action;
  if (query.dateFrom || query.dateTo) {
    where['timestamp'] = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
    };
  }

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({ where, skip: pagination.skip, take: pagination.take, orderBy: { timestamp: 'desc' } }),
    prisma.auditLog.count({ where }),
  ]);

  return paginated(logs.map(serializeAuditLog), total, pagination);
}

// ─── Notification Service ─────────────────────────────────────────────────────

function serializeNotification(n: {
  id: string; type: string; title: string; message: string; isRead: boolean; createdAt: Date;
}): Notification {
  return { id: n.id, type: n.type as Notification['type'], title: n.title, message: n.message, isRead: n.isRead, createdAt: n.createdAt.toISOString() };
}

export async function getNotifications(userId: string): Promise<Notification[]> {
  const notifications = await prisma.notification.findMany({
    where: { userId }, orderBy: { createdAt: 'desc' }, take: 50,
  });
  return notifications.map(serializeNotification);
}

export async function getUnreadCount(userId: string): Promise<{ count: number }> {
  const count = await prisma.notification.count({ where: { userId, isRead: false } });
  return { count };
}

export async function markNotificationRead(id: string, userId: string): Promise<Notification> {
  const notification = await prisma.notification.findUnique({ where: { id } });
  if (!notification || notification.userId !== userId) throw new AppError('Notification not found', 404, 'NOT_FOUND');

  const updated = await prisma.notification.update({ where: { id }, data: { isRead: true } });
  return serializeNotification(updated);
}

export async function markAllRead(userId: string): Promise<void> {
  await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
}

export async function deleteNotification(id: string, userId: string): Promise<void> {
  const notification = await prisma.notification.findUnique({ where: { id } });
  if (!notification || notification.userId !== userId) throw new AppError('Notification not found', 404, 'NOT_FOUND');
  await prisma.notification.delete({ where: { id } });
}

// ─── Search Service ───────────────────────────────────────────────────────────

export async function globalSearch(
  q: string,
  requesterId: string,
  requesterRole: UserRole,
  requesterOrgId: string
): Promise<SearchResult[]> {
  if (q.length < 2) throw new AppError('Query must be at least 2 characters', 400, 'QUERY_TOO_SHORT');

  const searchTerm = q.toLowerCase();
  const results: SearchResult[] = [];

  // Search addresses
  const addresses = await prisma.address.findMany({
    where: {
      orgId: requesterOrgId,
      OR: [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { code: { contains: searchTerm, mode: 'insensitive' } },
      ],
      ...(requesterRole === 'end_user' ? { userId: requesterId } : {}),
    },
    take: 5,
  });
  results.push(...addresses.map((a) => ({ type: 'address' as const, id: a.id, title: a.name, subtitle: a.code })));

  // Search users (admins only)
  if (requesterRole !== 'end_user') {
    const users = await prisma.user.findMany({
      where: {
        orgId: requesterOrgId,
        status: 'active',
        OR: [
          { fullName: { contains: searchTerm, mode: 'insensitive' } },
          { email: { contains: searchTerm, mode: 'insensitive' } },
        ],
      },
      take: 5,
    });
    results.push(...users.map((u) => ({ type: 'user' as const, id: u.id, title: u.fullName, subtitle: u.email })));
  }

  // Search routes
  const routes = await prisma.route.findMany({
    where: { userId: requesterId, name: { contains: searchTerm, mode: 'insensitive' } },
    take: 5,
  });
  results.push(...routes.map((r) => ({ type: 'route' as const, id: r.id, title: r.name || `${r.originName} → ${r.destinationName}`, subtitle: `${r.distanceKm} km` })));

  return results;
}
