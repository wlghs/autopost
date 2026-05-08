import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class RoomSubscriptionDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  room!: string;
}
