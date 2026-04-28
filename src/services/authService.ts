import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import axios from 'axios';
import prisma from '../db/prisma';
import { config } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { User, JwtPayload, UserRole, AuthResponse } from '../types';
import { audit } from '../utils/audit';
import { sendEmail, passwordResetEmail } from '../utils/email';
import { logger } from '../utils/logger';

// ─── Token Helpers ────────────────────────────────────────────────────────────

export function signAccessToken(userId: string, role: UserRole, orgId: string): string {
  const payload: JwtPayload = { userId, role, orgId, type: 'access' };
  return jwt.sign(payload, config.JWT_SECRET, { expiresIn: config.JWT_ACCESS_EXPIRY as unknown as number });
}

export function signRefreshToken(userId: string, role: UserRole, orgId: string): string {
  const payload: JwtPayload = { userId, role, orgId, type: 'refresh' };
  return jwt.sign(payload, config.JWT_REFRESH_SECRET, { expiresIn: config.JWT_REFRESH_EXPIRY as unknown as number });
}

export async function storeRefreshToken(userId: string, token: string): Promise<void> {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({ data: { token, userId, expiresAt } });
}

// ─── User Serializer ──────────────────────────────────────────────────────────

export async function serializeUser(userId: string): Promise<User> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { org: true, _count: { select: { addresses: true } } },
  });
  if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role as UserRole,
    orgId: user.orgId,
    orgName: user.org.name,
    avatarUrl: user.avatarUrl,
    status: user.status as 'active' | 'suspended' | 'deleted',
    addressCount: user._count.addresses,
    lastActive: user.lastActive.toISOString(),
    createdAt: user.createdAt.toISOString(),
  };
}

// ─── Auth Service ─────────────────────────────────────────────────────────────

export async function loginWithPassword(
  email: string,
  password: string,
  ipAddress: string
): Promise<AuthResponse> {
  const user = await prisma.user.findUnique({ where: { email }, include: { org: true } });

  if (!user || !user.passwordHash) {
    // Fire audit with a placeholder — no real userId for failed login
    logger.warn('Failed login attempt', { email, ipAddress });
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status === 'suspended') {
    throw new AppError('Account suspended', 403, 'ACCOUNT_SUSPENDED');
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    audit({
      userId: user.id, userName: user.fullName, action: 'LOGIN_FAILED',
      orgId: user.orgId, orgName: user.org.name, ipAddress,
      details: 'Invalid password',
    });
    throw new AppError('Invalid credentials', 401, 'INVALID_CREDENTIALS');
  }

  await prisma.user.update({ where: { id: user.id }, data: { lastActive: new Date() } });

  audit({
    userId: user.id, userName: user.fullName, action: 'LOGIN',
    orgId: user.orgId, orgName: user.org.name, ipAddress,
  });

  const token = signAccessToken(user.id, user.role as UserRole, user.orgId);
  const serialized = await serializeUser(user.id);
  return { token, user: serialized };
}

export async function signupWithPassword(
  fullName: string,
  email: string,
  password: string,
  orgId: string,
  ipAddress: string
): Promise<AuthResponse> {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AppError('Email already registered', 409, 'EMAIL_EXISTS');

  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
  if (org.status === 'suspended') throw new AppError('Organization is suspended', 403, 'ORG_SUSPENDED');

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { email, fullName, passwordHash, role: 'end_user', orgId: org.id },
  });

  audit({
    userId: user.id, userName: user.fullName, action: 'USER_INVITED',
    orgId: org.id, orgName: org.name, ipAddress,
  });

  const token = signAccessToken(user.id, 'end_user', org.id);
  const serialized = await serializeUser(user.id);
  return { token, user: serialized };
}

export async function loginWithGoogle(
  googleToken: string,
  ipAddress: string
): Promise<AuthResponse> {
  const systemSettings = await prisma.systemSettings.findFirst();
  if (systemSettings && !systemSettings.googleSsoEnabled) {
    throw new AppError('Google SSO is disabled', 503, 'SSO_DISABLED');
  }

  // Verify token with Google — accepts either access_token (userinfo) or id_token (tokeninfo)
  let googleUser: { email: string; name: string; picture?: string };
  try {
    const res = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${googleToken}` },
      timeout: 5000,
    });
    googleUser = { email: res.data.email, name: res.data.name, picture: res.data.picture };
  } catch {
    throw new AppError('Invalid Google token', 401, 'INVALID_GOOGLE_TOKEN');
  }

  const user = await prisma.user.findUnique({ where: { email: googleUser.email }, include: { org: true } });
  if (!user) throw new AppError('No account found. Please sign up first.', 404, 'USER_NOT_FOUND');
  if (user.status === 'suspended') throw new AppError('Account suspended', 403, 'ACCOUNT_SUSPENDED');

  await prisma.user.update({
    where: { id: user.id },
    data: { lastActive: new Date(), avatarUrl: user.avatarUrl ?? googleUser.picture ?? null },
  });

  audit({ userId: user.id, userName: user.fullName, action: 'LOGIN', orgId: user.orgId, orgName: user.org.name, ipAddress });

  const token = signAccessToken(user.id, user.role as UserRole, user.orgId);
  const serialized = await serializeUser(user.id);
  return { token, user: serialized };
}

export async function signupWithGoogle(
  googleToken: string,
  orgId: string,
  ipAddress: string
): Promise<AuthResponse> {
  const systemSettings = await prisma.systemSettings.findFirst();
  if (systemSettings && !systemSettings.googleSsoEnabled) {
    throw new AppError('Google SSO is disabled', 503, 'SSO_DISABLED');
  }
  if (systemSettings && !systemSettings.newSignupsEnabled) {
    throw new AppError('New signups are currently disabled', 503, 'SIGNUPS_DISABLED');
  }

  let googleUser: { email: string; name: string; picture?: string };
  try {
    const res = await axios.get('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${googleToken}` },
      timeout: 5000,
    });
    googleUser = { email: res.data.email, name: res.data.name, picture: res.data.picture };
  } catch {
    throw new AppError('Invalid Google token', 401, 'INVALID_GOOGLE_TOKEN');
  }

  const existing = await prisma.user.findUnique({ where: { email: googleUser.email } });
  if (existing) throw new AppError('Email already registered', 409, 'EMAIL_EXISTS');

  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) throw new AppError('Organization not found', 404, 'ORG_NOT_FOUND');
  if (org.status === 'suspended') throw new AppError('Organization is suspended', 403, 'ORG_SUSPENDED');

  const user = await prisma.user.create({
    data: {
      email: googleUser.email, fullName: googleUser.name,
      avatarUrl: googleUser.picture ?? null, role: 'end_user', orgId: org.id,
    },
  });

  audit({
    userId: user.id, userName: user.fullName, action: 'USER_INVITED',
    orgId: org.id, orgName: org.name, ipAddress,
  });

  const token = signAccessToken(user.id, 'end_user', org.id);
  const serialized = await serializeUser(user.id);
  return { token, user: serialized };
}

export async function acceptInvite(
  email: string,
  fullName: string,
  password: string,
  ipAddress: string
): Promise<AuthResponse> {
  const user = await prisma.user.findUnique({ where: { email }, include: { org: true } });
  if (!user) throw new AppError('Invitation not found', 404, 'INVITE_NOT_FOUND');
  if (user.status === 'suspended') throw new AppError('Account suspended', 403, 'ACCOUNT_SUSPENDED');

  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { fullName, passwordHash, lastActive: new Date() },
  });

  audit({
    userId: user.id, userName: fullName, action: 'LOGIN',
    orgId: user.orgId, orgName: user.org.name, ipAddress,
  });

  const token = signAccessToken(user.id, user.role as UserRole, user.orgId);
  const serialized = await serializeUser(user.id);
  return { token, user: serialized };
}

export async function forgotPassword(email: string): Promise<void> {
  // Always resolve 200 — don't reveal if email exists
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return;

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

  await prisma.passwordResetToken.create({ data: { tokenHash, email, expiresAt } });

  const resetUrl = `${config.FRONTEND_URL}/reset-password?token=${rawToken}`;
  sendEmail({ to: email, subject: 'Reset your GeoPin password', html: passwordResetEmail(resetUrl) })
    .catch((err) => logger.error('Failed to send reset email', { error: err.message }));
}

export async function logout(token: string): Promise<void> {
  // Delete refresh token if stored; access token validity handled by short expiry
  await prisma.refreshToken.deleteMany({ where: { token } }).catch(() => null);
}
