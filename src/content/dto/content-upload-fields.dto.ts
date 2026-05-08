import { Transform } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { parseStringList } from '../content.utils';

export class ContentUploadFieldsDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  text?: string;

  @IsOptional()
  @Transform(({ value }) => parseStringList(value))
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @Transform(({ value }) => parseStringList(value))
  @IsArray()
  @IsString({ each: true })
  categories?: string[];

  @IsOptional()
  @IsDateString()
  publishedAt?: string;
}
