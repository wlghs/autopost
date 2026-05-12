import { Body, Controller, Get, Post } from '@nestjs/common';
import { AppService } from './app.service';
import { ContentService } from './content/content.service';
import { ContentWatchService } from './content/content-watch.service';
import { BroadcastMessageDto } from './realtime/dto/broadcast-message.dto';
import { RealtimeService } from './realtime/realtime.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly realtimeService: RealtimeService,
    private readonly contentService: ContentService,
    private readonly contentWatchService: ContentWatchService,
  ) {}

  @Get()
  getOverview() {
    return this.appService.getOverview();
  }

  @Get('health')
  getHealth() {
    return {
      ...this.appService.getHealth(),
      websocket: this.realtimeService.getStatus(),
      content: this.contentService.getStatus(),
      watcher: this.contentWatchService.getStatus(),
    };
  }

  @Post('messages/broadcast')
  broadcast(@Body() payload: BroadcastMessageDto) {
    return this.realtimeService.broadcast(payload);
  }
}
