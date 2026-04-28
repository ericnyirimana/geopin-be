import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '../types';
import { verifyAccessToken } from '../utils/jwt';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ code: 'TOKEN_MISSING', message: 'No token provided' });
    return;
  }

  const token = authHeader.slice(7);
  try {
    const payload = verifyAccessToken(token);
    if (payload.type !== 'access') {
      res.status(401).json({ code: 'TOKEN_INVALID', message: 'Invalid token type' });
      return;
    }
    req.user = { userId: payload.userId, role: payload.role, orgId: payload.orgId };
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      res.status(401).json({ code: 'TOKEN_EXPIRED', message: 'Token expired' });
    } else {
      res.status(401).json({ code: 'TOKEN_INVALID', message: 'Invalid token' });
    }
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Unauthorized' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Forbidden' });
      return;
    }
    next();
  };
}

export function requireSameUserOrAdmin(req: Request, res: Response, next: NextFunction): void {
  const { userId } = req.params;
  if (!req.user) {
    res.status(401).json({ code: 'UNAUTHORIZED', message: 'Unauthorized' });
    return;
  }

  const isAdmin = ['super_admin', 'org_admin'].includes(req.user.role);
  const isSelf = req.user.userId === userId;

  if (!isAdmin && !isSelf) {
    res.status(403).json({ code: 'FORBIDDEN', message: 'Forbidden' });
    return;
  }
  next();
}
