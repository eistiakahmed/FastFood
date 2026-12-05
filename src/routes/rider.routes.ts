import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { riderController } from '../controllers/rider.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import { updateRiderAvailabilitySchema } from '../validators/paymentDelivery.schema';

const router = Router();

router.use(authenticate, requireRole(ROLES.RIDER), apiLimiter);

router.patch(
  '/me/availability',
  validate(updateRiderAvailabilitySchema),
  riderController.updateAvailability
);

export default router;
