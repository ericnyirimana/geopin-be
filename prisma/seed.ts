import { PrismaClient, UserRole, AddressCategory } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Create system settings
  await prisma.systemSettings.upsert({
    where: { id: 'system' },
    update: {},
    create: {
      id: 'system',
      maintenanceMode: false,
      newSignupsEnabled: true,
      googleSsoEnabled: true,
      addressCodeFormat: 'XX-XXX-XXXX',
    },
  });

  // Create demo organization
  const org = await prisma.organization.upsert({
    where: { name: 'GeoPin Demo Org' },
    update: {},
    create: {
      name: 'GeoPin Demo Org',
      primaryRegion: 'RW',
      addressCodePrefix: 'RW-KGL',
      status: 'active',
      ownerId: 'placeholder', // Updated below
    },
  });

  // Create super admin
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@geopin.app' },
    update: {},
    create: {
      email: 'superadmin@geopin.app',
      fullName: 'Super Admin',
      passwordHash: await bcrypt.hash('SuperAdmin123!', 12),
      role: UserRole.super_admin,
      orgId: org.id,
    },
  });

  // Update org owner
  await prisma.organization.update({
    where: { id: org.id },
    data: { ownerId: superAdmin.id },
  });

  // Create org admin
  const orgAdmin = await prisma.user.upsert({
    where: { email: 'admin@geopin.app' },
    update: {},
    create: {
      email: 'admin@geopin.app',
      fullName: 'Org Admin',
      passwordHash: await bcrypt.hash('OrgAdmin123!', 12),
      role: UserRole.org_admin,
      orgId: org.id,
    },
  });

  // Create end user
  const endUser = await prisma.user.upsert({
    where: { email: 'user@geopin.app' },
    update: {},
    create: {
      email: 'user@geopin.app',
      fullName: 'Demo User',
      passwordHash: await bcrypt.hash('User123!', 12),
      role: UserRole.end_user,
      orgId: org.id,
    },
  });

  // Create org settings
  await prisma.orgSettings.upsert({
    where: { orgId: org.id },
    update: {},
    create: {
      orgId: org.id,
      name: org.name,
      primaryRegion: 'RW',
      addressCodePrefix: 'RW-KGL',
    },
  });

  // Create demo addresses
  const addresses = [
    { name: 'Kigali Convention Centre', lat: -1.9441, lng: 30.0619, category: AddressCategory.office },
    { name: 'Kigali Heights', lat: -1.9500, lng: 30.0588, category: AddressCategory.office },
    { name: 'Home - Kimihurura', lat: -1.9355, lng: 30.0826, category: AddressCategory.home },
    { name: 'Delivery Hub - Remera', lat: -1.9558, lng: 30.1127, category: AddressCategory.delivery_point },
    { name: 'Office - Downtown', lat: -1.9536, lng: 30.0606, category: AddressCategory.office },
  ];

  for (let i = 0; i < addresses.length; i++) {
    const a = addresses[i];
    const code = `RW-KGL-${generateCode()}`;
    await prisma.address.upsert({
      where: { code },
      update: {},
      create: {
        code,
        name: a.name,
        category: a.category,
        description: `Demo address: ${a.name}`,
        lat: a.lat,
        lng: a.lng,
        region: 'Kigali, Rwanda',
        reverseGeocodedAddress: `${a.name}, Kigali, Rwanda`,
        isPublic: i < 2,
        userId: i % 2 === 0 ? endUser.id : orgAdmin.id,
        orgId: org.id,
      },
    });
  }

  console.log('✅ Seed complete');
  console.log('');
  console.log('Demo accounts:');
  console.log('  Super Admin: superadmin@geopin.app / SuperAdmin123!');
  console.log('  Org Admin:   admin@geopin.app      / OrgAdmin123!');
  console.log('  End User:    user@geopin.app        / User123!');
}

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
