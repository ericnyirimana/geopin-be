import { Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';

jest.mock('../utils/jwt', () => ({
  verifyAccessToken: jest.fn(),
}));
jest.mock('../config/env', () => ({
  config: { JWT_SECRET: 'test-secret-at-least-32-chars-long-xx' },
}));

import { verifyAccessToken } from '../utils/jwt';

function mockRes() {
  const res = { status: jest.fn(), json: jest.fn() } as unknown as Response;
  (res.status as jest.Mock).mockReturnValue(res);
  return res;
}

const next: NextFunction = jest.fn();

describe('requireAuth middleware', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 401 with no Authorization header', () => {
    const req = { headers: {} } as Request;
    const res = mockRes();
    requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 with invalid token', () => {
    const req = { headers: { authorization: 'Bearer bad-token' } } as Request;
    const res = mockRes();
    (verifyAccessToken as jest.Mock).mockImplementation(() => { throw new Error('invalid'); });
    requireAuth(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('calls next and sets req.user with valid token', () => {
    const payload = { userId: 'u1', role: 'end_user', orgId: 'o1', type: 'access' };
    (verifyAccessToken as jest.Mock).mockReturnValue(payload);
    const req = { headers: { authorization: 'Bearer valid-token' } } as Request;
    const res = mockRes();
    requireAuth(req, res, next);
    expect(next).toHaveBeenCalled();
    expect((req as Request & { user: unknown }).user).toMatchObject({ userId: 'u1', role: 'end_user' });
  });
});

describe('requireRole middleware', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 403 when role is not allowed', () => {
    const req = { user: { userId: 'u1', role: 'end_user', orgId: 'o1' } } as unknown as Request;
    const res = mockRes();
    requireRole('super_admin')(req, res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next when role is allowed', () => {
    const req = { user: { userId: 'u1', role: 'org_admin', orgId: 'o1' } } as unknown as Request;
    const res = mockRes();
    requireRole('org_admin', 'super_admin')(req, res, next);
    expect(next).toHaveBeenCalled();
  });
});
