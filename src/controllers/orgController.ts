import { Request, Response, NextFunction } from 'express';
import { inviteUserSchema, orgUserQuerySchema, updateOrgSettingsSchema } from '../validators';
import * as userService from '../services/userService';
import * as adminService from '../services/adminService';
import { getAuditLogs } from '../services/dataServices';
import { streamCsv } from '../utils/csv';

const ip = (req: Request) => req.ip ?? 'unknown';

export const getOrgUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = orgUserQuerySchema.parse(req.query);
    const result = await userService.getOrgUsers(req.params.orgId, req.user!.role, req.user!.orgId, query);
    res.json(result);
  } catch (err) { next(err); }
};

export const inviteUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, role } = inviteUserSchema.parse(req.body);
    const user = await userService.inviteUser(req.params.orgId, email, role, req.user!.userId, ip(req));
    res.status(201).json(user);
  } catch (err) { next(err); }
};

export const removeUserFromOrg = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await userService.removeUserFromOrg(req.params.userId, req.user!.userId, ip(req));
    res.status(204).send();
  } catch (err) { next(err); }
};

export const exportUsersCsv = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await userService.getOrgUsers(req.params.orgId, req.user!.role, req.user!.orgId, { limit: '10000' });
    streamCsv(res, 'users.csv', ['id', 'email', 'fullName', 'role', 'status', 'addressCount', 'lastActive', 'createdAt'], result.data);
  } catch (err) { next(err); }
};

export const getOrgSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await adminService.getOrgSettings(req.params.orgId);
    res.json(settings);
  } catch (err) { next(err); }
};

export const updateOrgSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updateOrgSettingsSchema.parse(req.body);
    const settings = await adminService.updateOrgSettings(req.params.orgId, data, req.user!.userId, ip(req));
    res.json(settings);
  } catch (err) { next(err); }
};

export const getOrgAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await getAuditLogs(req.params.orgId, req.user!.role, req.user!.orgId, req.query as Record<string, string>);
    res.json(result);
  } catch (err) { next(err); }
};
