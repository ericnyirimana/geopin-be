import { Request, Response, NextFunction } from 'express';
import { loginSchema, signupSchema, googleLoginSchema, googleSignupSchema, acceptInviteSchema, forgotPasswordSchema } from '../validators';
import * as authService from '../services/authService';

const ip = (req: Request) => req.ip ?? req.socket.remoteAddress ?? 'unknown';

export const login = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const result = await authService.loginWithPassword(email, password, ip(req));
    res.json(result);
  } catch (err) { next(err); }
};

export const signup = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { fullName, email, password, orgId } = signupSchema.parse(req.body);
    const result = await authService.signupWithPassword(fullName, email, password, orgId, ip(req));
    res.status(201).json(result);
  } catch (err) { next(err); }
};

export const loginWithGoogle = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { googleToken } = googleLoginSchema.parse(req.body);
    const result = await authService.loginWithGoogle(googleToken, ip(req));
    res.json(result);
  } catch (err) { next(err); }
};

export const signupWithGoogle = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { googleToken, orgId } = googleSignupSchema.parse(req.body);
    const result = await authService.signupWithGoogle(googleToken, orgId, ip(req));
    res.status(201).json(result);
  } catch (err) { next(err); }
};

export const acceptInvite = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, fullName, password } = acceptInviteSchema.parse(req.body);
    const result = await authService.acceptInvite(email, fullName, password, ip(req));
    res.json(result);
  } catch (err) { next(err); }
};

export const forgotPassword = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email } = forgotPasswordSchema.parse(req.body);
    await authService.forgotPassword(email);
    res.json({ message: 'If that email exists, a reset link has been sent.' });
  } catch (err) { next(err); }
};

export const logout = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.headers.authorization!.slice(7);
    await authService.logout(token);
    res.status(204).send();
  } catch (err) { next(err); }
};

export const getMe = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await authService.serializeUser(req.user!.userId);
    res.json(user);
  } catch (err) { next(err); }
};
