import {
  BadRequestException,
  Body,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ContentService } from './content.service';
import { ContentUploadFieldsDto } from './dto/content-upload-fields.dto';

type UploadedBinaryFile = {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
};

@Controller('content')
export class ContentController {
  constructor(private readonly contentService: ContentService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadContent(
    @UploadedFile() file: UploadedBinaryFile | undefined,
    @Body() body: ContentUploadFieldsDto,
  ) {
    if (!file) {
      throw new BadRequestException('file is required.');
    }

    return this.contentService.publishContent({
      filename: file.originalname,
      mimeType: file.mimetype,
      buffer: file.buffer,
      title: body.title,
      text: body.text,
      tags: body.tags,
      categories: body.categories,
      publishedAt: body.publishedAt,
      source: 'http',
    });
  }
}
