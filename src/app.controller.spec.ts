import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ContentService } from './content/content.service';
import { ContentWatchService } from './content/content-watch.service';
import { RealtimeService } from './realtime/realtime.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        {
          provide: AppService,
          useValue: {
            getOverview: jest.fn().mockReturnValue({ name: 'autopost' }),
            getHealth: jest.fn().mockReturnValue({ status: 'ok' }),
          },
        },
        {
          provide: RealtimeService,
          useValue: {
            getStatus: jest.fn().mockReturnValue({ ready: true }),
            broadcast: jest.fn(),
          },
        },
        {
          provide: ContentService,
          useValue: {
            getStatus: jest.fn().mockReturnValue({ ready: true }),
          },
        },
        {
          provide: ContentWatchService,
          useValue: {
            getStatus: jest.fn().mockReturnValue({ ready: false }),
          },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return overview payload', () => {
      expect(appController.getOverview()).toEqual({ name: 'autopost' });
    });
  });
});
