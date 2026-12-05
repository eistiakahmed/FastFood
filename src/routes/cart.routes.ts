import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { cartController } from '../controllers/cart.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import {
  addCartItemSchema,
  idParamSchema,
  updateCartItemSchema,
} from '../validators/cartAddress.schema';

const router = Router();

router.use(authenticate, requireRole(ROLES.CUSTOMER), apiLimiter);

router.get('/', cartController.getCart);
router.post('/items', validate(addCartItemSchema), cartController.addItem);
router.patch('/items/:id', validate(updateCartItemSchema), cartController.updateItem);
router.delete('/items/:id', validate(idParamSchema), cartController.removeItem);

export default router;
