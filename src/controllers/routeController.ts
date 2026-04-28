import { Request, Response, NextFunction } from 'express';
import { saveRouteSchema } from '../validators';
import * as routeService from '../services/routeService';

export const saveRoute = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = saveRouteSchema.parse(req.body);
    const route = await routeService.saveRoute(data, req.user!.userId);
    res.status(201).json(route);
  } catch (err) { next(err); }
};

export const getRoutes = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await routeService.getRoutes(req.user!.userId, req.query as Record<string, string>);
    res.json(result);
  } catch (err) { next(err); }
};

export const getRouteById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const route = await routeService.getRouteById(req.params.id, req.user!.userId);
    res.json(route);
  } catch (err) { next(err); }
};

export const deleteRoute = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await routeService.deleteRoute(req.params.id, req.user!.userId);
    res.status(204).send();
  } catch (err) { next(err); }
};
