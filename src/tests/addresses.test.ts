import { getAddressById, createAddress, deleteAddress } from '../services/addressService';
import prisma from '../db/prisma';

jest.mock('../db/prisma', () => ({
  address: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  organization: { findUnique: jest.fn() },
  orgSettings: { findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  auditLog: { create: jest.fn() },
}));

jest.mock('../utils/audit', () => ({ audit: jest.fn() }));
jest.mock('../utils/codeGenerator', () => ({ generateUniqueAddressCode: jest.fn().mockResolvedValue('RW-KGL-TEST') }));
jest.mock('../utils/geocoding', () => ({ reverseGeocode: jest.fn().mockResolvedValue({ displayName: 'Kigali, Rwanda', region: 'Kigali' }) }));
jest.mock('../config/env', () => ({ config: { FRONTEND_URL: 'http://localhost:5173' } }));

const mockAddress = {
  id: 'addr-1', code: 'RW-KGL-TEST', name: 'Home', category: 'home',
  description: '', lat: -1.94, lng: 30.06, region: 'Kigali', reverseGeocodedAddress: 'Kigali, Rwanda',
  isPublic: false, userId: 'user-1', orgId: 'org-1',
  createdAt: new Date(), updatedAt: new Date(),
  user: { fullName: 'Test User' },
};

describe('addressService — getAddressById', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 404 when address does not exist', async () => {
    (prisma.address.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(getAddressById('bad-id', 'user-1', 'end_user', 'org-1'))
      .rejects.toMatchObject({ status: 404, code: 'NOT_FOUND' });
  });

  it('throws 403 when end_user accesses another user address', async () => {
    (prisma.address.findUnique as jest.Mock).mockResolvedValue({ ...mockAddress, userId: 'other-user' });
    await expect(getAddressById('addr-1', 'user-1', 'end_user', 'org-1'))
      .rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('returns address for the owner', async () => {
    (prisma.address.findUnique as jest.Mock).mockResolvedValue(mockAddress);
    const result = await getAddressById('addr-1', 'user-1', 'end_user', 'org-1');
    expect(result).toMatchObject({ id: 'addr-1', code: 'RW-KGL-TEST' });
  });

  it('returns any org address for org_admin', async () => {
    (prisma.address.findUnique as jest.Mock).mockResolvedValue({ ...mockAddress, userId: 'other-user' });
    const result = await getAddressById('addr-1', 'admin-user', 'org_admin', 'org-1');
    expect(result.id).toBe('addr-1');
  });
});

describe('addressService — createAddress', () => {
  beforeEach(() => jest.clearAllMocks());

  it('generates code and geocodes on creation', async () => {
    (prisma.orgSettings.findUnique as jest.Mock).mockResolvedValue({ addressCodePrefix: 'RW-KGL' });
    (prisma.address.create as jest.Mock).mockResolvedValue(mockAddress);
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue({ name: 'Test Org' });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ fullName: 'Test User', org: { name: 'Test Org' } });

    const result = await createAddress(
      { name: 'Home', category: 'home', description: '', lat: -1.94, lng: 30.06 },
      'user-1', 'end_user', 'org-1', '127.0.0.1'
    );
    expect(result.code).toBe('RW-KGL-TEST');
  });
});

describe('addressService — deleteAddress', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 404 if address not found', async () => {
    (prisma.address.findUnique as jest.Mock).mockResolvedValue(null);
    await expect(deleteAddress('bad-id', 'user-1', 'end_user', 'org-1', '127.0.0.1'))
      .rejects.toMatchObject({ status: 404 });
  });

  it('throws 403 if end_user deletes another user address', async () => {
    (prisma.address.findUnique as jest.Mock).mockResolvedValue({ ...mockAddress, userId: 'other-user', user: { fullName: 'Other' } });
    await expect(deleteAddress('addr-1', 'user-1', 'end_user', 'org-1', '127.0.0.1'))
      .rejects.toMatchObject({ status: 403 });
  });

  it('deletes successfully for owner', async () => {
    (prisma.address.findUnique as jest.Mock).mockResolvedValue(mockAddress);
    (prisma.address.delete as jest.Mock).mockResolvedValue(mockAddress);
    (prisma.organization.findUnique as jest.Mock).mockResolvedValue({ name: 'Test Org' });
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ fullName: 'Test User', org: { name: 'Test Org' } });

    await expect(deleteAddress('addr-1', 'user-1', 'end_user', 'org-1', '127.0.0.1'))
      .resolves.toBeUndefined();
    expect(prisma.address.delete).toHaveBeenCalledWith({ where: { id: 'addr-1' } });
  });
});
