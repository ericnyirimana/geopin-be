import { Request, Response, NextFunction } from 'express';
import { updateProfileSchema, changePasswordSchema } from '../validators';
import * as userService from '../services/userService';

const ip = (req: Request) => req.ip ?? 'unknown';

export const getUserProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await userService.getUserProfile(req.params.userId);
    res.json(user);
  } catch (err) { next(err); }
};

export const updateUserProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updateProfileSchema.parse(req.body);
    const user = await userService.updateUserProfile(req.params.userId, req.user!.userId, req.user!.role, data);
    res.json(user);
  } catch (err) { next(err); }
};

export const changePassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    await userService.changePassword(req.params.userId, currentPassword, newPassword);
    res.json({ message: 'Password updated successfully' });
  } catch (err) { next(err); }
};

export const deleteUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await userService.deleteUser(req.params.userId, req.user!.userId, req.user!.role, ip(req));
    res.status(204).send();
  } catch (err) { next(err); }
};

export const updateUserRole = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await userService.updateUserRole(req.params.userId, req.body, req.user!.userId, ip(req));
    res.json(user);
  } catch (err) { next(err); }
};

export const impersonateUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await userService.impersonateUser(req.params.userId, req.user!.userId, ip(req));
    res.json(result);
  } catch (err) { next(err); }
};
