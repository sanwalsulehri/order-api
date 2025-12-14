import { ApiProperty } from '@nestjs/swagger';

export class ErrorDetailDto {
  [key: string]: any;
}

export class ErrorResponseDto {
  @ApiProperty({ example: 'ORDER_NOT_FOUND' })
  code: string;

  @ApiProperty({ example: 'Order with ID 123 not found' })
  message: string;

  @ApiProperty({ example: '2025-01-26T10:30:00Z' })
  timestamp: string;

  @ApiProperty({ example: '/api/v1/orders/123' })
  path: string;

  @ApiProperty({ type: ErrorDetailDto, required: false })
  details?: ErrorDetailDto;
}

