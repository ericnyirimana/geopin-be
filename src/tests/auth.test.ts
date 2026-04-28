import { loginWithPassword, signupWithPassword, forgotPassword } from '../services/authService';
import prisma from '../db/prisma';
import bcrypt from 'bcryptjs';

jest.mock('../db/prisma', () => ({
  user: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
  },
  organization: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
  orgSettings: { create: jest.fn() },
  systemSettings: { findFirst: jest.fn() },
  passwordResetToken: { create: jest.fn() },
  auditLog: { create: jest.fn() },
  $transaction: jest.fn((fn: (tx: typeof prisma) => unknown) => fn(prisma)),
}));

jest.mock('../utils/audit', () => ({ audit: jest.fn() }));
jest.mock('../utils/email', () => ({ sendEmail: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../config/env', () => ({
  config: {
    JWT_SECRET: 'test-secret-at-least-32-chars-long-xx',
    JWT_REFRESH_SECRET: 'test-refresh-secret-at-least-32-chars',
    JWT_ACCESS_EXPIRY: '15m',
    JWT_REFRESH_EXPIRY: '7d',
    FRONTEND_URL: 'http://localhost:5173',
    NODE_ENV: 'test',
  },
}));

const mockOrg = { id: 'org-1', name: 'Test Org' };
const mockUser = {
  id: 'user-1',
  email: 'test@example.com',
  fullName: 'Test User',
  passwordHash: '',
  role: 'end_user',
  orgId: 'org-1',
  avatarUrl: null,
  status: 'active',
  lastActive: new Date(),
  createdAt: new Date(),
  org: mockOrg,
  _count: { addresses: 0 },
};

beforeAll(async () => {
  mockUser.passwordHash = await bcrypt.hash('Password123!', 12);
});

describe('authService — loginWithPassword', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 401 when user does not exist', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(loginWithPassword('nobody@example.com', 'pass', '127.0.0.1'))
      .rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('throws 403 when user is suspended', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ ...mockUser, status: 'suspended' });
    await expect(loginWithPassword('test@example.com', 'Password123!', '127.0.0.1'))
      .rejects.toMatchObject({ status: 403, code: 'ACCOUNT_SUSPENDED' });
  });

  it('throws 401 when password is wrong', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(mockUser);
    await expect(loginWithPassword('test@example.com', 'wrongpassword', '127.0.0.1'))
      .rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('returns token and user on successful login', async () => {
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(mockUser)       // findUnique in loginWithPassword
      .mockResolvedValueOnce({ ...mockUser, _count: { addresses: 0 } }); // serializeUser
    (prisma.user.update as jest.Mock).mockResolvedValue(mockUser);

    const result = await loginWithPassword('test@example.com', 'Password123!', '127.0.0.1');
    expect(result).toHaveProperty('token');
    expect(result.user).toMatchObject({ id: 'user-1', email: 'test@example.com' });
  });
});

describe('authService — signupWithPassword', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 409 when email already exists', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ id: 'existing' });
    await expect(signupWithPassword('Name', 'taken@example.com', 'Password123!', 'org-1', '127.0.0.1'))
      .rejects.toMatchObject({ status: 409, code: 'EMAIL_EXISTS' });
  });

  it('throws 404 when org does not exist', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(signupWithPassword('New User', 'new@example.com', 'Password123!', 'bad-org-id', '127.0.0.1'))
      .rejects.toMatchObject({ status: 404, code: 'ORG_NOT_FOUND' });
  });

  it('creates end_user in existing org on success', async () => {
    const newUser = { ...mockUser, id: 'new-user', email: 'new@example.com', role: 'end_user' };
    (prisma.user.findUnique as jest.Mock)
      .mockResolvedValueOnce(null)   // email uniqueness check
      .mockResolvedValueOnce({ ...newUser, org: mockOrg, _count: { addresses: 0 } }); // serializeUser
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue({ ...mockOrg, status: 'active' });
    (prisma.user.create as jest.Mock).mockResolvedValue(newUser);

    const result = await signupWithPassword('New User', 'new@example.com', 'Password123!', 'org-1', '127.0.0.1');
    expect(result).toHaveProperty('token');
    expect(prisma.organization.create).not.toHaveBeenCalled();
    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ role: 'end_user', orgId: 'org-1' }) })
    );
  });
});

describe('authService — forgotPassword', () => {
  beforeEach(() => jest.clearAllMocks());

  it('resolves silently when user does not exist (security)', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(forgotPassword('nobody@example.com')).resolves.toBeUndefined();
  });
});
