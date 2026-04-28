import { AuditAction } from '../types';
import prisma from '../db/prisma';
import { logger } from './logger';

interface AuditParams {
  userId: string;
  userName: string;
  action: AuditAction;
  resourceType?: string;
  resourceId?: string;
  resourceName?: string;
  ipAddress?: string;
  orgId: string;
  orgName: string;
  details?: string;
}

/**
 * Write to the audit log. Always fire-and-forget — never awaited in request handlers.
 * Failures are logged but never propagate to the caller.
 */
export function audit(params: AuditParams): void {
  prisma.auditLog
    .create({
      data: {
        userId: params.userId,
        userName: params.userName,
        action: params.action as never,
        resourceType: params.resourceType ?? '',
        resourceId: params.resourceId ?? '',
        resourceName: params.resourceName ?? '',
        ipAddress: params.ipAddress ?? '',
        orgId: params.orgId,
        orgName: params.orgName,
        details: params.details ?? '',
      },
    })
    .catch((err: Error) => {
      logger.error('Audit log write failed', { error: err.message, params });
    });
}
