import { IsBase64, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { ContentUploadFieldsDto } from './content-upload-fields.dto';

export class WsContentUploadDto extends ContentUploadFieldsDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  filename!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  mimeType!: string;

  @IsString()
  @IsNotEmpty()
  @IsBase64()
  contentBase64!: string;
}
