import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsPositive, Min } from 'class-validator';

export class ConfirmOrderDto {
  @ApiProperty({ example: 1234, description: 'Total amount in cents' })
  @IsInt()
  @IsPositive()
  @Min(1)
  totalCents: number;
}

