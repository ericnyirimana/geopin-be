import { Router } from 'express';
import { requireAuth } from '../middleware/auth';
import * as addressController from '../controllers/addressController';

const router = Router();

router.get('/', requireAuth, addressController.getAddresses);
router.get('/export/csv', requireAuth, addressController.exportCsv);
router.get('/code/:code', addressController.getByCode);
router.get('/:id', requireAuth, addressController.getById);
router.post('/', requireAuth, addressController.createAddress);
router.put('/:id', requireAuth, addressController.updateAddress);
router.delete('/:id', requireAuth, addressController.deleteAddress);
router.post('/:id/share', requireAuth, addressController.shareAddress);

export default router;
