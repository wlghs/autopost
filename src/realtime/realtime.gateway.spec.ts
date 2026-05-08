import { RealtimeGateway } from './realtime.gateway';
import { RealtimeService } from './realtime.service';
import { WS_EVENTS } from './constants';
import { ContentService } from '../content/content.service';

describe('RealtimeGateway', () => {
  it('emits content.uploaded after successful base64 upload', async () => {
    const publishContent = jest.fn().mockResolvedValue({ ok: true });
    const realtimeService = {
      bindServer: jest.fn(),
    } as unknown as RealtimeService;
    const contentService = {
      publishContent,
    } as unknown as ContentService;
    const gateway = new RealtimeGateway(realtimeService, contentService);
    const client = {
      emit: jest.fn(),
    };

    const result = await gateway.handleContentUpload(client as never, {
      filename: 'note.txt',
      mimeType: 'text/plain',
      contentBase64: Buffer.from('hello world').toString('base64'),
    });

    expect(publishContent).toHaveBeenCalledWith(
      expect.objectContaining({
        filename: 'note.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('hello world'),
        source: 'ws',
      }),
    );
    expect(client.emit).toHaveBeenCalledWith(WS_EVENTS.contentUploaded, result);
  });
});
