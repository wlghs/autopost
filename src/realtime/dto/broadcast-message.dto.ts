import {
  Allow,
  IsDefined,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class BroadcastMessageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  event!: string;

  @IsDefined()
  @Allow()
  payload!: unknown;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  room?: string;
}
