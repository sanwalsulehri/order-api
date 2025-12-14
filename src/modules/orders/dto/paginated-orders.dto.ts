import { ApiProperty } from '@nestjs/swagger';
import { OrderResponseDto } from './order-response.dto';

export class PaginatedOrdersDto {
  @ApiProperty({ type: [OrderResponseDto] })
  items: OrderResponseDto[];

  @ApiProperty({ example: 'eyJjcmVhdGVkQXQiOiIyMDI1LTAxLTI2VDEwOjMwOjAwWiIsImlkIjoiMTIzIn0=', nullable: true, required: false })
  nextCursor?: string | null;
}

