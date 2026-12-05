import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { logger } from './config/logger';
import { httpMetricsMiddleware, metricsHandler } from './config/metrics';
import { initSentry } from './config/sentry';
import { openApiSpec } from './config/swagger';
import routes from './routes';
import healthRoutes from './routes/health.routes';
import { notFoundHandler, errorHandler } from './middlewares/errorHandler';
import { requestIdMiddleware } from './middlewares/requestId';

initSentry();

const app = express();

// Exactly one trusted proxy hop (nginx) — required for X-Forwarded-For to be
// honored; without this express-rate-limit v8 throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR
// behind the reverse proxy and all proxied requests 500.
app.set('trust proxy', 1);
app.use(requestIdMiddleware);
app.use(httpMetricsMiddleware);

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

if (env.NODE_ENV !== 'test') {
  app.use(
    morgan('combined', {
      stream: { write: (msg: string) => logger.info(msg.trim()) },
    })
  );
}

app.use('/health', healthRoutes);
app.get('/metrics', metricsHandler);
// API docs are for development only — never expose the API surface in production
if (env.NODE_ENV !== 'production') {
  app.get('/api-docs.json', (_req, res) => res.status(200).json(openApiSpec));
  app.use('/api-docs', ...swaggerUi.serve, swaggerUi.setup(openApiSpec));
}
app.use('/api/v1', routes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
