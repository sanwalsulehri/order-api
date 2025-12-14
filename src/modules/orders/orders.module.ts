import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrdersController } from './orders.controller';
import { OrdersService } from './services/orders.service';
import { IdempotencyService } from './services/idempotency.service';
import { Order } from './entities/order.entity';
import { Outbox } from './entities/outbox.entity';
import { IdempotencyKey } from './entities/idempotency-key.entity';
import { EventPublisherService } from '../../events/event-publisher.service';

@Module({
  imports: [TypeOrmModule.forFeature([Order, Outbox, IdempotencyKey])],
  controllers: [OrdersController],
  providers: [OrdersService, IdempotencyService, EventPublisherService],
})
export class OrdersModule {}

