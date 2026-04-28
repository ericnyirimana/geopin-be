import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import * as routeController from '../controllers/routeController';
import * as userController from '../controllers/userController';
import * as orgController from '../controllers/orgController';

// ─── Routes ───────────────────────────────────────────────────────────────────
export const routesRouter = Router();

routesRouter.post('/', requireAuth, routeController.saveRoute);
routesRouter.get('/', requireAuth, routeController.getRoutes);
routesRouter.get('/:id', requireAuth, routeController.getRouteById);
routesRouter.delete('/:id', requireAuth, routeController.deleteRoute);

// ─── Users ────────────────────────────────────────────────────────────────────
export const usersRouter = Router();

usersRouter.get('/profile/:userId', requireAuth, userController.getUserProfile);
usersRouter.put('/profile/:userId', requireAuth, userController.updateUserProfile);
usersRouter.post('/:userId/change-password', requireAuth, userController.changePassword);
usersRouter.delete('/:userId', requireAuth, userController.deleteUser);
usersRouter.post('/:userId/role', requireAuth, userController.updateUserRole);
usersRouter.post('/:userId/impersonate', requireAuth, userController.impersonateUser);

// ─── Org ──────────────────────────────────────────────────────────────────────
export const orgRouter = Router();

orgRouter.get('/:orgId/users', requireAuth, requireRole('org_admin', 'super_admin'), orgController.getOrgUsers);
orgRouter.post('/:orgId/users/invite', requireAuth, requireRole('org_admin', 'super_admin'), orgController.inviteUser);
orgRouter.delete('/users/:userId', requireAuth, requireRole('org_admin', 'super_admin'), orgController.removeUserFromOrg);
orgRouter.get('/:orgId/users/export/csv', requireAuth, requireRole('org_admin', 'super_admin'), orgController.exportUsersCsv);
orgRouter.get('/:orgId/settings', requireAuth, requireRole('org_admin', 'super_admin'), orgController.getOrgSettings);
orgRouter.put('/:orgId/settings', requireAuth, requireRole('org_admin', 'super_admin'), orgController.updateOrgSettings);
orgRouter.get('/:orgId/audit', requireAuth, requireRole('org_admin', 'super_admin'), orgController.getOrgAuditLogs);
