import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { deliveryController } from '../controllers/delivery.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import {
  acceptDeliverySchema,
  availableDeliveriesSchema,
  updateDeliveryStatusSchema,
} from '../validators/paymentDelivery.schema';

const router = Router();

router.use(authenticate, requireRole(ROLES.RIDER), apiLimiter);

router.get('/available', validate(availableDeliveriesSchema), deliveryController.listAvailable);
router.post('/:orderId/accept', validate(acceptDeliverySchema), deliveryController.acceptOrder);
router.patch('/:id/status', validate(updateDeliveryStatusSchema), deliveryController.updateStatus);

export default router;
