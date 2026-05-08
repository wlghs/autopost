import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './app.bootstrap';
import { AppModule } from './app.module';
import { WS_NAMESPACE } from './realtime/constants';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  const configService = app.get(ConfigService);
  const host = configService.get<string>('app.host') ?? '0.0.0.0';
  const port = configService.get<number>('app.port') ?? 3000;
  const globalPrefix = configService.get<string>('app.globalPrefix') ?? 'api';

  await app.listen(port, host);

  const logger = new Logger('Bootstrap');
  logger.log(`HTTP server listening on http://${host}:${port}/${globalPrefix}`);
  logger.log(`WebSocket namespace available at ${WS_NAMESPACE}`);
}

void bootstrap();
