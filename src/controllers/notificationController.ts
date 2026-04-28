import { Request, Response, NextFunction } from 'express';
import * as dataServices from '../services/dataServices';

export const getNotifications = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notifications = await dataServices.getNotifications(req.user!.userId);
    res.json(notifications);
  } catch (err) { next(err); }
};

export const getUnreadCount = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const count = await dataServices.getUnreadCount(req.user!.userId);
    res.json(count);
  } catch (err) { next(err); }
};

export const markNotificationRead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notification = await dataServices.markNotificationRead(req.params.id, req.user!.userId);
    res.json(notification);
  } catch (err) { next(err); }
};

export const markAllRead = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await dataServices.markAllRead(req.user!.userId);
    res.status(204).send();
  } catch (err) { next(err); }
};

export const deleteNotification = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await dataServices.deleteNotification(req.params.id, req.user!.userId);
    res.status(204).send();
  } catch (err) { next(err); }
};
