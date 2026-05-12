import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import contentConfig from './content/content.config';
import { ContentController } from './content/content.controller';
import { ContentGitService } from './content/content-git.service';
import { ContentService } from './content/content.service';
import { ContentStorageService } from './content/content-storage.service';
import { ContentWatchService } from './content/content-watch.service';
import appConfig from './config/app.config';
import { envValidationSchema } from './config/env.validation';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { RealtimeService } from './realtime/realtime.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: ['.env.local', '.env'],
      expandVariables: true,
      load: [appConfig, contentConfig],
      validationSchema: envValidationSchema,
      validationOptions: {
        allowUnknown: true,
        abortEarly: true,
      },
    }),
  ],
  controllers: [AppController, ContentController],
  providers: [
    AppService,
    RealtimeService,
    RealtimeGateway,
    ContentService,
    ContentStorageService,
    ContentGitService,
    ContentWatchService,
  ],
})
export class AppModule {}
