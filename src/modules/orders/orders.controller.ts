import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Headers,
  UseGuards,
  UseInterceptors,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { OrdersService } from './services/orders.service';
import { IdempotencyService } from './services/idempotency.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { ConfirmOrderDto } from './dto/confirm-order.dto';
import { OrderResponseDto } from './dto/order-response.dto';
import { PaginatedOrdersDto } from './dto/paginated-orders.dto';
import { TenantGuard } from '../../tenant/guards/tenant.guard';
import { Tenant } from '../../tenant/decorators/tenant.decorator';
import { CorrelationIdInterceptor } from '../../common/interceptors/correlation-id.interceptor';
import { ResponseHeaderInterceptor } from '../../common/interceptors/response-header.interceptor';
import {
  MissingIdempotencyKeyError,
  MissingIfMatchError,
} from '../../common/errors/custom-errors';
import { IsInt, IsOptional, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';

class PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value))
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  cursor?: string;
}

@ApiTags('orders')
@Controller('api/v1/orders')
@UseGuards(TenantGuard)
@UseInterceptors(CorrelationIdInterceptor, ResponseHeaderInterceptor)
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly idempotencyService: IdempotencyService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create a new draft order (idempotent)' })
  @ApiHeader({
    name: 'Idempotency-Key',
    description: 'Idempotency key for the request',
    required: true,
  })
  @ApiHeader({
    name: 'X-Tenant-Id',
    description: 'Tenant identifier',
    required: true,
  })
  @ApiResponse({ status: 200, type: OrderResponseDto })
  @ApiResponse({ status: 409, description: 'Idempotency key conflict' })
  async create(
    @Tenant() tenantId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() createOrderDto: CreateOrderDto,
  ): Promise<OrderResponseDto> {
    if (!idempotencyKey) {
      throw new MissingIdempotencyKeyError();
    }

    const requestBody = createOrderDto || {};

    // Check for conflicts
    await this.idempotencyService.checkConflict(
      tenantId,
      idempotencyKey,
      requestBody,
    );

    // Check for cached response
    const cachedResponse = await this.idempotencyService.getCachedResponse(
      tenantId,
      idempotencyKey,
    );

    if (cachedResponse && cachedResponse.id) {
      return cachedResponse as OrderResponseDto;
    }

    // Create new order
    const order = await this.ordersService.create(tenantId);

    const response: OrderResponseDto = {
      id: order.id,
      tenantId: order.tenantId,
      status: order.status,
      version: order.version,
      createdAt: order.createdAt,
    };

    // Store response for idempotency
    await this.idempotencyService.storeResponse(
      tenantId,
      idempotencyKey,
      requestBody,
      response,
    );

    return response;
  }

  @Patch(':id/confirm')
  @ApiOperation({ summary: 'Confirm an order (optimistic locking)' })
  @ApiHeader({
    name: 'If-Match',
    description: 'Expected version number',
    required: true,
  })
  @ApiHeader({
    name: 'X-Tenant-Id',
    description: 'Tenant identifier',
    required: true,
  })
  @ApiResponse({ status: 200, type: OrderResponseDto })
  @ApiResponse({ status: 409, description: 'Optimistic lock conflict' })
  async confirm(
    @Param('id') id: string,
    @Tenant() tenantId: string,
    @Headers('if-match') ifMatch: string,
    @Body() confirmOrderDto: ConfirmOrderDto,
  ): Promise<OrderResponseDto> {
    if (!ifMatch) {
      throw new MissingIfMatchError();
    }

    const expectedVersion = parseInt(ifMatch.replace(/"/g, ''), 10);
    if (isNaN(expectedVersion)) {
      throw new MissingIfMatchError();
    }

    const order = await this.ordersService.confirm(
      id,
      tenantId,
      confirmOrderDto.totalCents,
      expectedVersion,
    );

    return {
      id: order.id,
      tenantId: order.tenantId,
      status: order.status,
      version: order.version,
      totalCents: order.totalCents,
      createdAt: order.createdAt,
    };
  }

  @Post(':id/close')
  @ApiOperation({ summary: 'Close an order and write to outbox' })
  @ApiHeader({
    name: 'X-Tenant-Id',
    description: 'Tenant identifier',
    required: true,
  })
  @ApiResponse({ status: 200, type: OrderResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid order status' })
  async close(
    @Param('id') id: string,
    @Tenant() tenantId: string,
  ): Promise<OrderResponseDto> {
    const order = await this.ordersService.close(id, tenantId);

    return {
      id: order.id,
      tenantId: order.tenantId,
      status: order.status,
      version: order.version,
      totalCents: order.totalCents,
      createdAt: order.createdAt,
    };
  }

  @Get()
  @ApiOperation({ summary: 'List orders with keyset pagination' })
  @ApiHeader({
    name: 'X-Tenant-Id',
    description: 'Tenant identifier',
    required: true,
  })
  @ApiResponse({ status: 200, type: PaginatedOrdersDto })
  async findAll(
    @Tenant() tenantId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedOrdersDto> {
    const limit = query.limit || 20;
    const { items, nextCursor } = await this.ordersService.findAll(
      tenantId,
      limit,
      query.cursor,
    );

    return {
      items: items.map((order) => ({
        id: order.id,
        tenantId: order.tenantId,
        status: order.status,
        version: order.version,
        totalCents: order.totalCents,
        createdAt: order.createdAt,
      })),
      nextCursor,
    };
  }
}

