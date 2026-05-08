import { Body, Controller, Get, Post } from '@nestjs/common';
import { AppService } from './app.service';
import { ContentService } from './content/content.service';
import { BroadcastMessageDto } from './realtime/dto/broadcast-message.dto';
import { RealtimeService } from './realtime/realtime.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly realtimeService: RealtimeService,
    private readonly contentService: ContentService,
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
    };
  }

  @Post('messages/broadcast')
  broadcast(@Body() payload: BroadcastMessageDto) {
    return this.realtimeService.broadcast(payload);
  }
}
