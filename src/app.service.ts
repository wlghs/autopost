import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ContentService } from './content/content.service';
import { ContentWatchService } from './content/content-watch.service';
import { WS_EVENTS, WS_NAMESPACE } from './realtime/constants';

@Injectable()
export class AppService {
  constructor(
    private readonly configService: ConfigService,
    private readonly contentService: ContentService,
    private readonly contentWatchService: ContentWatchService,
  ) {}

  getOverview() {
    const globalPrefix =
      this.configService.get<string>('app.globalPrefix') ?? 'api';

    return {
      name: this.configService.get<string>('app.name') ?? 'autopost',
      environment: this.configService.get<string>('app.env') ?? 'development',
      http: {
        basePath: `/${globalPrefix}`,
        endpoints: {
          overview: `/${globalPrefix}`,
          health: `/${globalPrefix}/health`,
          broadcast: `/${globalPrefix}/messages/broadcast`,
          contentUpload: `/${globalPrefix}/content/upload`,
        },
      },
      websocket: {
        namespace: WS_NAMESPACE,
        events: WS_EVENTS,
      },
      content: this.contentService.getStatus(),
      watcher: this.contentWatchService.getStatus(),
    };
  }

  getHealth() {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      environment: this.configService.get<string>('app.env') ?? 'development',
    };
  }
}
