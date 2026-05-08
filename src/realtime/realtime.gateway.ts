import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Namespace, Socket } from 'socket.io';
import { ContentService } from '../content/content.service';
import { WsContentUploadDto } from '../content/dto/ws-content-upload.dto';
import { WS_EVENTS, WS_NAMESPACE } from './constants';
import { RoomSubscriptionDto } from './dto/room-subscription.dto';
import { RealtimeService } from './realtime.service';

@WebSocketGateway({
  namespace: WS_NAMESPACE,
  cors: {
    origin: true,
    credentials: false,
  },
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly realtimeService: RealtimeService,
    private readonly contentService: ContentService,
  ) {}

  afterInit(server: Namespace): void {
    this.realtimeService.bindServer(server);
    this.logger.log(`WebSocket gateway ready at namespace "${WS_NAMESPACE}".`);
  }

  handleConnection(client: Socket): void {
    client.emit(WS_EVENTS.ready, {
      clientId: client.id,
      namespace: WS_NAMESPACE,
      connectedAt: new Date().toISOString(),
    });
    this.logger.log(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  @SubscribeMessage(WS_EVENTS.ping)
  handlePing(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: unknown,
  ) {
    const response = {
      clientId: client.id,
      payload: payload ?? null,
      repliedAt: new Date().toISOString(),
    };

    client.emit(WS_EVENTS.pong, response);
    return response;
  }

  @SubscribeMessage(WS_EVENTS.joinRoom)
  async handleJoinRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomSubscriptionDto,
  ) {
    await client.join(payload.room);

    const response = {
      clientId: client.id,
      room: payload.room,
      joinedAt: new Date().toISOString(),
    };

    client.emit(WS_EVENTS.joinedRoom, response);
    return response;
  }

  @SubscribeMessage(WS_EVENTS.leaveRoom)
  async handleLeaveRoom(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: RoomSubscriptionDto,
  ) {
    await client.leave(payload.room);

    const response = {
      clientId: client.id,
      room: payload.room,
      leftAt: new Date().toISOString(),
    };

    client.emit(WS_EVENTS.leftRoom, response);
    return response;
  }

  @SubscribeMessage(WS_EVENTS.contentUpload)
  async handleContentUpload(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: WsContentUploadDto,
  ) {
    try {
      const result = await this.contentService.publishContent({
        filename: payload.filename,
        mimeType: payload.mimeType,
        buffer: Buffer.from(payload.contentBase64, 'base64'),
        title: payload.title,
        text: payload.text,
        tags: payload.tags,
        categories: payload.categories,
        publishedAt: payload.publishedAt,
        source: 'ws',
      });

      client.emit(WS_EVENTS.contentUploaded, result);
      return result;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Content upload failed.';
      const response = {
        ok: false,
        message,
      };

      client.emit(WS_EVENTS.contentFailed, response);
      throw error;
    }
  }
}
