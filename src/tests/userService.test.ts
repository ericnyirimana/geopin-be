import { getUserProfile, updateUserProfile, changePassword, deleteUser, inviteUser } from '../services/userService';
import prisma from '../db/prisma';
import bcrypt from 'bcryptjs';

jest.mock('../db/prisma', () => ({
  user: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  },
  organization: { findUnique: jest.fn() },
  auditLog: { create: jest.fn() },
}));

jest.mock('../utils/audit', () => ({ audit: jest.fn() }));
jest.mock('../utils/email', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../services/authService', () => ({ signAccessToken: jest.fn().mockReturnValue('mock-token') }));
jest.mock('../config/env', () => ({
  config: {
    FRONTEND_URL: 'http://localhost:5173',
    JWT_SECRET: 'test-secret-at-least-32-chars-long-xx',
    JWT_ACCESS_EXPIRY: '15m',
  },
}));

const userIncludeResult = {
  id: 'u1', email: 'user@test.com', fullName: 'Test User', role: 'end_user',
  orgId: 'o1', avatarUrl: null, status: 'active',
  lastActive: new Date(), createdAt: new Date(),
  org: { name: 'Test Org' }, _count: { addresses: 3 },
};

describe('userService — getUserProfile', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 404 if user not found', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(getUserProfile('bad-id')).rejects.toMatchObject({ status: 404 });
  });

  it('returns serialized user', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(userIncludeResult);
    const result = await getUserProfile('u1');
    expect(result).toMatchObject({ id: 'u1', email: 'user@test.com', addressCount: 3 });
  });
});

describe('userService — updateUserProfile', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 403 if non-admin updates another user', async () => {
    await expect(updateUserProfile('other-id', 'my-id', 'end_user', { fullName: 'Hacker' }))
      .rejects.toMatchObject({ status: 403 });
  });

  it('throws 409 if new email is taken', async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'other-user' });
    await expect(updateUserProfile('u1', 'u1', 'end_user', { email: 'taken@test.com' }))
      .rejects.toMatchObject({ status: 409 });
  });

  it('allows user to update their own profile', async () => {
    (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.user.update as jest.Mock).mockResolvedValue(userIncludeResult);
    const result = await updateUserProfile('u1', 'u1', 'end_user', { fullName: 'New Name' });
    expect(result.id).toBe('u1');
  });
});

describe('userService — changePassword', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 403 if current password is wrong', async () => {
    const hash = await bcrypt.hash('correct', 12);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'u1', passwordHash: hash });
    await expect(changePassword('u1', 'wrong-password', 'newpass123'))
      .rejects.toMatchObject({ status: 403, code: 'WRONG_PASSWORD' });
  });

  it('updates password hash on success', async () => {
    const hash = await bcrypt.hash('correct123', 12);
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'u1', passwordHash: hash });
    (prisma.user.update as jest.Mock).mockResolvedValue({});
    await changePassword('u1', 'correct123', 'newpass123');
    expect(prisma.user.update).toHaveBeenCalled();
  });
});

describe('userService — deleteUser', () => {
  beforeEach(() => jest.clearAllMocks());

  it('performs soft delete (status → deleted)', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ ...userIncludeResult, org: { name: 'Test Org' } });
    (prisma.user.update as jest.Mock).mockResolvedValue({});
    await deleteUser('u1', 'u1', 'end_user', '127.0.0.1');
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'deleted' }) })
    );
  });
});

describe('userService — inviteUser', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 409 if user already in org', async () => {
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue({ id: 'o1', name: 'Org' });
    (prisma.user.findFirst as jest.Mock).mockResolvedValue({ id: 'existing' });
    await expect(inviteUser('o1', 'existing@test.com', 'end_user', 'admin-id', '127.0.0.1'))
      .rejects.toMatchObject({ status: 409, code: 'ALREADY_IN_ORG' });
  });
});
