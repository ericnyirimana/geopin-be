import prisma from '../db/prisma';
import { AppError } from '../middleware/errorHandler';
import { Route, PaginatedResponse } from '../types';
import { parsePagination, paginated } from '../utils/pagination';

function serializeRoute(r: {
  id: string; name: string; originLat: number; originLng: number; originName: string;
  destinationId: string; destinationName: string; coordinates: unknown;
  distanceKm: number; estimatedMinutes: number; qualityScore: number;
  userId: string; createdAt: Date;
}): Route {
  return {
    id: r.id, name: r.name, originLat: r.originLat, originLng: r.originLng,
    originName: r.originName, destinationId: r.destinationId, destinationName: r.destinationName,
    coordinates: r.coordinates as [number, number][],
    distanceKm: r.distanceKm, estimatedMinutes: r.estimatedMinutes,
    qualityScore: r.qualityScore, userId: r.userId,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function saveRoute(
  data: Omit<Route, 'id' | 'createdAt' | 'userId'>,
  requesterId: string
): Promise<Route> {
  const route = await prisma.route.create({
    data: {
      name: data.name, originLat: data.originLat, originLng: data.originLng,
      originName: data.originName, destinationId: data.destinationId,
      destinationName: data.destinationName, coordinates: data.coordinates,
      distanceKm: data.distanceKm, estimatedMinutes: data.estimatedMinutes,
      qualityScore: data.qualityScore, userId: requesterId,
    },
  });
  return serializeRoute(route);
}

export async function getRoutes(
  requesterId: string,
  query: { page?: string; limit?: string; userId?: string }
): Promise<PaginatedResponse<Route>> {
  const pagination = parsePagination(query);
  const where = { userId: requesterId };
  const [routes, total] = await Promise.all([
    prisma.route.findMany({ where, skip: pagination.skip, take: pagination.take, orderBy: { createdAt: 'desc' } }),
    prisma.route.count({ where }),
  ]);
  return paginated(routes.map(serializeRoute), total, pagination);
}

export async function getRouteById(id: string, requesterId: string): Promise<Route> {
  const route = await prisma.route.findUnique({ where: { id } });
  if (!route || route.userId !== requesterId) throw new AppError('Route not found', 404, 'NOT_FOUND');
  return serializeRoute(route);
}

export async function deleteRoute(id: string, requesterId: string): Promise<void> {
  const route = await prisma.route.findUnique({ where: { id } });
  if (!route || route.userId !== requesterId) throw new AppError('Route not found', 404, 'NOT_FOUND');
  await prisma.route.delete({ where: { id } });
}
