export const WS_NAMESPACE = '/ws';
export const WS_EVENTS = {
  ready: 'system.ready',
  ping: 'system.ping',
  pong: 'system.pong',
  joinRoom: 'room.join',
  leaveRoom: 'room.leave',
  joinedRoom: 'room.joined',
  leftRoom: 'room.left',
  broadcast: 'message.broadcast',
  contentUpload: 'content.upload',
  contentUploaded: 'content.uploaded',
  contentFailed: 'content.failed',
} as const;
