import { Router } from 'express';
import authRoutes from './auth.routes';
import categoryRoutes from './category.routes';
import healthRoutes from './health.routes';
import menuItemRoutes from './menuItem.routes';
import restaurantRoutes from './restaurant.routes';
import userRoutes from './user.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/categories', categoryRoutes);
router.use('/restaurants', restaurantRoutes);
router.use('/menu-items', menuItemRoutes);

export default router;
