import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import { authRateLimiter } from '../middleware/rateLimiter';
import * as authController from '../controllers/authController';

const router = Router();

router.post('/login', authRateLimiter, authController.login);
router.post('/signup', authRateLimiter, authController.signup);
router.post('/login/google', authRateLimiter, authController.loginWithGoogle);
router.post('/signup/google', authRateLimiter, authController.signupWithGoogle);
router.post('/accept-invite', authRateLimiter, authController.acceptInvite);
router.post('/forgot-password', authRateLimiter, authController.forgotPassword);
router.post('/logout', requireAuth, authController.logout);
router.get('/me', requireAuth, authController.getMe);

export default router;
