import { Request, Response, NextFunction } from 'express';
import { createOrgSchema, updateSystemSettingsSchema } from '../validators';
import * as adminService from '../services/adminService';
import { getAuditLogs } from '../services/dataServices';

const ip = (req: Request) => req.ip ?? 'unknown';

export const getAllUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await adminService.getAllUsers(req.query as Record<string, string>);
    res.json(result);
  } catch (err) { next(err); }
};

export const getOrgStats = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await adminService.getOrgStats(req.params.orgId);
    res.json(stats);
  } catch (err) { next(err); }
};

export const getPlatformStats = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await adminService.getPlatformStats();
    res.json(stats);
  } catch (err) { next(err); }
};

export const getAllOrgs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await adminService.getAllOrgs(req.query as Record<string, string>);
    res.json(result);
  } catch (err) { next(err); }
};

export const getOrgById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const org = await adminService.getOrgById(req.params.orgId);
    res.json(org);
  } catch (err) { next(err); }
};

export const createOrg = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = createOrgSchema.parse(req.body);
    const org = await adminService.createOrg(data, req.user!.userId, ip(req));
    res.status(201).json(org);
  } catch (err) { next(err); }
};

export const suspendOrg = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const org = await adminService.suspendOrg(req.params.orgId, req.user!.userId, ip(req));
    res.json(org);
  } catch (err) { next(err); }
};

export const deleteOrg = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await adminService.deleteOrg(req.params.orgId, req.user!.userId, ip(req));
    res.status(204).send();
  } catch (err) { next(err); }
};

export const getSystemSettings = async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const settings = await adminService.getSystemSettings();
    res.json(settings);
  } catch (err) { next(err); }
};

export const updateSystemSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updateSystemSettingsSchema.parse(req.body);
    const settings = await adminService.updateSystemSettings(data, req.user!.userId, ip(req));
    res.json(settings);
  } catch (err) { next(err); }
};

export const getGlobalAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await getAuditLogs('', 'super_admin', '', req.query as Record<string, string>);
    res.json(result);
  } catch (err) { next(err); }
};
