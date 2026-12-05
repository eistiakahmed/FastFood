import { Router } from 'express';
import addressRoutes from './address.routes';
import adminRoutes from './admin.routes';
import authRoutes from './auth.routes';
import cartRoutes from './cart.routes';
import categoryRoutes from './category.routes';
import couponRoutes from './coupon.routes';
import deliveryRoutes from './delivery.routes';
import healthRoutes from './health.routes';
import menuItemRoutes from './menuItem.routes';
import orderRoutes from './order.routes';
import paymentRoutes from './payment.routes';
import restaurantRoutes from './restaurant.routes';
import riderRoutes from './rider.routes';
import uploadRoutes from './upload.routes';
import userRoutes from './user.routes';

const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/addresses', addressRoutes);
router.use('/categories', categoryRoutes);
router.use('/restaurants', restaurantRoutes);
router.use('/menu-items', menuItemRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/payments', paymentRoutes);
router.use('/coupons', couponRoutes);
router.use('/deliveries', deliveryRoutes);
router.use('/riders', riderRoutes);
router.use('/admin', adminRoutes);
router.use('/uploads', uploadRoutes);

export default router;
