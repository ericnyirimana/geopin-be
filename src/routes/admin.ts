import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import * as adminController from '../controllers/adminController';

const router = Router();

router.get('/users', requireAuth, requireRole('super_admin'), adminController.getAllUsers);
router.get('/org/:orgId/stats', requireAuth, requireRole('org_admin', 'super_admin'), adminController.getOrgStats);
router.get('/platform/stats', requireAuth, requireRole('super_admin'), adminController.getPlatformStats);
router.get('/organizations', requireAuth, requireRole('super_admin'), adminController.getAllOrgs);
router.get('/organizations/:orgId', requireAuth, requireRole('super_admin'), adminController.getOrgById);
router.post('/organizations', requireAuth, requireRole('super_admin'), adminController.createOrg);
router.post('/organizations/:orgId/suspend', requireAuth, requireRole('super_admin'), adminController.suspendOrg);
router.delete('/organizations/:orgId', requireAuth, requireRole('super_admin'), adminController.deleteOrg);
router.get('/system/settings', requireAuth, requireRole('super_admin'), adminController.getSystemSettings);
router.put('/system/settings', requireAuth, requireRole('super_admin'), adminController.updateSystemSettings);
router.get('/audit', requireAuth, requireRole('super_admin'), adminController.getGlobalAuditLogs);

export default router;
