import { registerAs } from '@nestjs/config';

export default registerAs('app', () => ({
  name: process.env.APP_NAME ?? 'autopost',
  env: process.env.NODE_ENV ?? 'development',
  host: process.env.APP_HOST ?? '0.0.0.0',
  port: parseInt(process.env.APP_PORT ?? process.env.PORT ?? '3000', 10),
  globalPrefix: process.env.APP_GLOBAL_PREFIX ?? 'api',
  corsOrigin: process.env.APP_CORS_ORIGIN ?? '*',
}));
