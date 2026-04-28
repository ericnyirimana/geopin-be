import prisma from '../db/prisma';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomSegment(length: number): string {
  return Array.from(
    { length },
    () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]
  ).join('');
}

/**
 * Generate a unique address code in the format PREFIX-XXXX
 * e.g. RW-KGL-7X4A
 * Retries up to 10 times on collision (DB unique constraint).
 */
export async function generateUniqueAddressCode(prefix: string): Promise<string> {
  const cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9-]/g, '');

  for (let attempt = 0; attempt < 10; attempt++) {
    const code = `${cleanPrefix}-${randomSegment(4)}`;
    const existing = await prisma.address.findUnique({ where: { code } });
    if (!existing) return code;
  }

  // Extremely unlikely — fall back to longer code
  return `${cleanPrefix}-${randomSegment(4)}${randomSegment(2)}`;
}
