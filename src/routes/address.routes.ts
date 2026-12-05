import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { addressController } from '../controllers/address.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import { createAddressSchema } from '../validators/cartAddress.schema';

const router = Router();

router.use(authenticate, requireRole(ROLES.CUSTOMER), apiLimiter);

router.post('/', validate(createAddressSchema), addressController.create);
router.get('/', addressController.list);

export default router;
