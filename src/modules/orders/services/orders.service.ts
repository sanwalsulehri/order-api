import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Order, OrderStatus } from '../entities/order.entity';
import { Outbox } from '../entities/outbox.entity';
import {
  OrderNotFoundError,
  OptimisticLockError,
  InvalidOrderStatusError,
} from '../../../common/errors/custom-errors';
import { EventPublisherService } from '../../../events/event-publisher.service';
import { IdempotencyService } from './idempotency.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(Outbox)
    private readonly outboxRepository: Repository<Outbox>,
    private readonly eventPublisher: EventPublisherService,
    private readonly idempotencyService: IdempotencyService,
    private readonly dataSource: DataSource,
  ) {}

  async create(tenantId: string): Promise<Order> {
    const order = this.orderRepository.create({
      tenantId,
      status: OrderStatus.DRAFT,
      version: 1,
      totalCents: null,
    });

    const savedOrder = await this.orderRepository.save(order);

    // Publish event
    await this.eventPublisher.publish('orders.created', tenantId, {
      orderId: savedOrder.id,
      tenantId: savedOrder.tenantId,
      status: savedOrder.status,
      version: savedOrder.version,
      createdAt: savedOrder.createdAt.toISOString(),
    });

    return savedOrder;
  }

  async findOne(id: string, tenantId: string): Promise<Order> {
    const order = await this.orderRepository.findOne({
      where: { id, tenantId },
    });

    if (!order) {
      throw new OrderNotFoundError(id);
    }

    return order;
  }

  async confirm(
    id: string,
    tenantId: string,
    totalCents: number,
    expectedVersion: number,
  ): Promise<Order> {
    const order = await this.findOne(id, tenantId);

    if (order.status !== OrderStatus.DRAFT) {
      throw new InvalidOrderStatusError(
        order.status,
        OrderStatus.DRAFT,
      );
    }

    if (order.version !== expectedVersion) {
      throw new OptimisticLockError(order.version);
    }

    order.status = OrderStatus.CONFIRMED;
    order.totalCents = totalCents;
    order.version += 1;

    const updatedOrder = await this.orderRepository.save(order);

    // Publish event
    await this.eventPublisher.publish('orders.confirmed', tenantId, {
      orderId: updatedOrder.id,
      tenantId: updatedOrder.tenantId,
      status: updatedOrder.status,
      version: updatedOrder.version,
      totalCents: updatedOrder.totalCents,
      confirmedAt: updatedOrder.updatedAt.toISOString(),
    });

    return updatedOrder;
  }

  async close(id: string, tenantId: string): Promise<Order> {
    const order = await this.findOne(id, tenantId);

    if (order.status !== OrderStatus.CONFIRMED) {
      throw new InvalidOrderStatusError(
        order.status,
        OrderStatus.CONFIRMED,
      );
    }

    // Use transaction to ensure atomicity
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Update order
      order.status = OrderStatus.CLOSED;
      order.version += 1;
      const updatedOrder = await queryRunner.manager.save(order);

      // Insert into outbox
      const outbox = queryRunner.manager.create(Outbox, {
        eventType: 'orders.closed',
        orderId: updatedOrder.id,
        tenantId: updatedOrder.tenantId,
        payload: {
          orderId: updatedOrder.id,
          tenantId: updatedOrder.tenantId,
          totalCents: updatedOrder.totalCents,
          closedAt: updatedOrder.updatedAt.toISOString(),
        },
        publishedAt: null,
      });

      await queryRunner.manager.save(outbox);

      await queryRunner.commitTransaction();

      return updatedOrder;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findAll(
    tenantId: string,
    limit: number,
    cursor?: string,
  ): Promise<{ items: Order[]; nextCursor: string | null }> {
    const queryBuilder = this.orderRepository
      .createQueryBuilder('order')
      .where('order.tenantId = :tenantId', { tenantId })
      .orderBy('order.createdAt', 'DESC')
      .addOrderBy('order.id', 'DESC')
      .limit(limit + 1); // Fetch one extra to determine if there's a next page

    if (cursor) {
      try {
        const decoded = Buffer.from(cursor, 'base64').toString('utf-8');
        const { createdAt, id } = JSON.parse(decoded);
        queryBuilder.andWhere(
          '(order.createdAt < :createdAt OR (order.createdAt = :createdAt AND order.id < :id))',
          { createdAt: new Date(createdAt), id },
        );
      } catch (error) {
        // Invalid cursor, ignore it
      }
    }

    const orders = await queryBuilder.getMany();

    let nextCursor: string | null = null;
    if (orders.length > limit) {
      const lastOrder = orders[limit - 1];
      const cursorData = {
        createdAt: lastOrder.createdAt.toISOString(),
        id: lastOrder.id,
      };
      nextCursor = Buffer.from(JSON.stringify(cursorData)).toString('base64');
      orders.pop(); // Remove the extra item
    }

    return { items: orders, nextCursor };
  }
}

