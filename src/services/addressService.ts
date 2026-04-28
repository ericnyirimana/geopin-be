import prisma from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { Address, UserRole, PaginatedResponse } from '../types';
import { audit } from '../utils/audit';
import { generateUniqueAddressCode } from '../utils/codeGenerator';
import { reverseGeocode } from '../utils/geocoding';
import { parsePagination, paginated } from '../utils/pagination';
import { config } from '../config/env';

function serializeAddress(a: {
  id: string; code: string; name: string; category: string; description: string;
  lat: number; lng: number; region: string; reverseGeocodedAddress: string;
  isPublic: boolean; userId: string; orgId: string; createdAt: Date; updatedAt: Date;
  user: { fullName: string };
}): Address {
  return {
    id: a.id, code: a.code, name: a.name,
    category: a.category as Address['category'],
    description: a.description, lat: a.lat, lng: a.lng,
    region: a.region, reverseGeocodedAddress: a.reverseGeocodedAddress,
    userId: a.userId, userName: a.user.fullName,
    orgId: a.orgId, isPublic: a.isPublic,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export async function getAddresses(
  requesterId: string,
  requesterRole: UserRole,
  requesterOrgId: string,
  query: { page?: string; limit?: string; search?: string; category?: string; userId?: string; dateFrom?: string; dateTo?: string; scope?: 'org' }
): Promise<PaginatedResponse<Address>> {
  const pagination = parsePagination(query);

  const where: Record<string, unknown> = {};

  if (requesterRole === 'end_user') {
    // scope=org lets the user search all addresses in their org (e.g. route planner)
    // default: only their own addresses
    if (query.scope === 'org') {
      where['orgId'] = requesterOrgId;
    } else {
      where['userId'] = requesterId;
    }
  } else if (requesterRole === 'org_admin') {
    where['orgId'] = requesterOrgId;
    if (query.userId) where['userId'] = query.userId;
  } else {
    // super_admin sees all
    if (query.userId) where['userId'] = query.userId;
  }

  if (query.search) {
    where['OR'] = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { code: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  if (query.category) where['category'] = query.category;
  if (query.dateFrom || query.dateTo) {
    where['createdAt'] = {
      ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
      ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
    };
  }

  const [addresses, total] = await Promise.all([
    prisma.address.findMany({ where, include: { user: true }, skip: pagination.skip, take: pagination.take, orderBy: { createdAt: 'desc' } }),
    prisma.address.count({ where }),
  ]);

  return paginated(addresses.map(serializeAddress), total, pagination);
}

export async function getAddressById(id: string, requesterId: string, requesterRole: UserRole, requesterOrgId: string): Promise<Address> {
  const address = await prisma.address.findUnique({ where: { id }, include: { user: true } });
  if (!address) throw new AppError('Address not found', 404, 'NOT_FOUND');

  if (requesterRole === 'end_user' && address.userId !== requesterId) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }
  if (requesterRole === 'org_admin' && address.orgId !== requesterOrgId) {
    throw new AppError('Forbidden', 403, 'FORBIDDEN');
  }

  return serializeAddress(address);
}

export async function getAddressByCode(code: string): Promise<Address> {
  const address = await prisma.address.findUnique({ where: { code }, include: { user: true } });
  if (!address || !address.isPublic) throw new AppError('Address not found', 404, 'NOT_FOUND');
  return serializeAddress(address);
}

export async function createAddress(
  data: { name: string; category: string; description: string; lat: number; lng: number; isPublic?: boolean },
  requesterId: string,
  _requesterRole: UserRole,
  requesterOrgId: string,
  ipAddress: string
): Promise<Address> {
  const orgSettings = await prisma.orgSettings.findUnique({ where: { orgId: requesterOrgId } });
  const prefix = orgSettings?.addressCodePrefix ?? 'RW-KGL';

  const [code, geo] = await Promise.all([
    generateUniqueAddressCode(prefix),
    reverseGeocode(data.lat, data.lng),
  ]);

  const address = await prisma.address.create({
    data: {
      code, name: data.name, category: data.category as never,
      description: data.description, lat: data.lat, lng: data.lng,
      region: geo.region, reverseGeocodedAddress: geo.displayName,
      isPublic: data.isPublic ?? false,
      userId: requesterId, orgId: requesterOrgId,
    },
    include: { user: true },
  });

  const org = await prisma.organization.findUnique({ where: { id: requesterOrgId } });
  audit({
    userId: requesterId, userName: address.user.fullName, action: 'ADDRESS_CREATED',
    resourceType: 'Address', resourceId: address.id, resourceName: address.name,
    orgId: requesterOrgId, orgName: org?.name ?? '', ipAddress,
  });

  return serializeAddress(address);
}

export async function updateAddress(
  id: string,
  data: { name?: string; category?: string; description?: string; isPublic?: boolean },
  requesterId: string,
  requesterRole: UserRole,
  requesterOrgId: string,
  ipAddress: string
): Promise<Address> {
  const existing = await prisma.address.findUnique({ where: { id } });
  if (!existing) throw new AppError('Address not found', 404, 'NOT_FOUND');

  if (requesterRole === 'end_user' && existing.userId !== requesterId) throw new AppError('Forbidden', 403, 'FORBIDDEN');
  if (requesterRole === 'org_admin' && existing.orgId !== requesterOrgId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  const address = await prisma.address.update({
    where: { id },
    data: { ...data, category: data.category as never },
    include: { user: true },
  });

  const org = await prisma.organization.findUnique({ where: { id: requesterOrgId } });
  audit({
    userId: requesterId, userName: address.user.fullName, action: 'ADDRESS_UPDATED',
    resourceType: 'Address', resourceId: address.id, resourceName: address.name,
    orgId: requesterOrgId, orgName: org?.name ?? '', ipAddress,
  });

  return serializeAddress(address);
}

export async function deleteAddress(id: string, requesterId: string, requesterRole: UserRole, requesterOrgId: string, ipAddress: string): Promise<void> {
  const address = await prisma.address.findUnique({ where: { id }, include: { user: true } });
  if (!address) throw new AppError('Address not found', 404, 'NOT_FOUND');

  if (requesterRole === 'end_user' && address.userId !== requesterId) throw new AppError('Forbidden', 403, 'FORBIDDEN');
  if (requesterRole === 'org_admin' && address.orgId !== requesterOrgId) throw new AppError('Forbidden', 403, 'FORBIDDEN');

  await prisma.address.delete({ where: { id } });

  const org = await prisma.organization.findUnique({ where: { id: requesterOrgId } });
  audit({
    userId: requesterId, userName: address.user.fullName, action: 'ADDRESS_DELETED',
    resourceType: 'Address', resourceId: address.id, resourceName: address.name,
    orgId: requesterOrgId, orgName: org?.name ?? '', ipAddress,
  });
}

export async function shareAddress(id: string, _requesterId: string): Promise<{ shareUrl: string; code: string }> {
  const address = await prisma.address.findUnique({ where: { id } });
  if (!address) throw new AppError('Address not found', 404, 'NOT_FOUND');

  // Make public if not already
  if (!address.isPublic) {
    await prisma.address.update({ where: { id }, data: { isPublic: true } });
  }

  const shareUrl = `${config.FRONTEND_URL}/share/${address.code}`;
  return { shareUrl, code: address.code };
}
