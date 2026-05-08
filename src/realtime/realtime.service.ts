import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { Namespace } from 'socket.io';
import { WS_NAMESPACE } from './constants';

type BroadcastInput = {
  event: string;
  payload: unknown;
  room?: string;
};

@Injectable()
export class RealtimeService {
  private server?: Namespace;

  bindServer(server: Namespace): void {
    this.server = server;
  }

  broadcast({ event, payload, room }: BroadcastInput) {
    if (!this.server) {
      throw new InternalServerErrorException(
        'WebSocket server is not ready yet.',
      );
    }

    if (room) {
      this.server.to(room).emit(event, payload);
    } else {
      this.server.emit(event, payload);
    }

    return {
      ok: true,
      event,
      room: room ?? null,
      namespace: WS_NAMESPACE,
      emittedAt: new Date().toISOString(),
    };
  }

  getStatus() {
    return {
      namespace: WS_NAMESPACE,
      connectedClients: this.server?.sockets.size ?? 0,
      ready: Boolean(this.server),
    };
  }
}
