import { Request, Response, NextFunction } from 'express';
import { searchQuerySchema } from '../validators';
import * as dataServices from '../services/dataServices';

export const globalSearch = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { q } = searchQuerySchema.parse(req.query);
    const results = await dataServices.globalSearch(q, req.user!.userId, req.user!.role, req.user!.orgId);
    res.json(results);
  } catch (err) { next(err); }
};
