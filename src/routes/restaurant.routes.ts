import { Router } from 'express';
import { ROLES } from '../constants/roles';
import { menuItemController } from '../controllers/menuItem.controller';
import { restaurantController } from '../controllers/restaurant.controller';
import { reviewController } from '../controllers/review.controller';
import { authenticate } from '../middlewares/auth';
import { apiLimiter } from '../middlewares/rateLimit';
import { requireRole } from '../middlewares/role';
import { validate } from '../middlewares/validate';
import {
  createMenuItemSchema,
  createRestaurantSchema,
  idParamSchema,
  listRestaurantsSchema,
  updateRestaurantSchema,
} from '../validators/catalog.schema';
import { listReviewsSchema } from '../validators/reviewAdmin.schema';

const router = Router();

router.use(authenticate, apiLimiter);

router.get('/', validate(listRestaurantsSchema), restaurantController.list);
router.get('/:id', validate(idParamSchema), restaurantController.getById);
router.get('/:id/menu', validate(idParamSchema), menuItemController.getMenu);
router.get('/:id/reviews', validate(listReviewsSchema), reviewController.listByRestaurant);

router.post('/', requireRole(ROLES.OWNER), validate(createRestaurantSchema), restaurantController.create);
router.patch(
  '/:id',
  requireRole(ROLES.OWNER, ROLES.ADMIN),
  validate(updateRestaurantSchema),
  restaurantController.update
);

router.post(
  '/:id/menu-items',
  requireRole(ROLES.OWNER),
  validate(createMenuItemSchema),
  menuItemController.create
);

export default router;
