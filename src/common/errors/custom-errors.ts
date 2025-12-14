import { HttpException, HttpStatus } from '@nestjs/common';

export class OrderNotFoundError extends HttpException {
  constructor(orderId: string) {
    super(
      {
        code: 'ORDER_NOT_FOUND',
        message: `Order with ID ${orderId} not found`,
        details: { orderId },
      },
      HttpStatus.NOT_FOUND,
    );
  }
}

export class IdempotencyKeyConflictError extends HttpException {
  constructor() {
    super(
      {
        code: 'IDEMPOTENCY_KEY_CONFLICT',
        message: 'Idempotency key conflict: same key with different request body',
        details: {},
      },
      HttpStatus.CONFLICT,
    );
  }
}

export class OptimisticLockError extends HttpException {
  constructor(currentVersion: number) {
    super(
      {
        code: 'OPTIMISTIC_LOCK_CONFLICT',
        message: `Optimistic lock conflict: current version is ${currentVersion}`,
        details: { currentVersion },
      },
      HttpStatus.CONFLICT,
    );
  }
}

export class InvalidOrderStatusError extends HttpException {
  constructor(currentStatus: string, requiredStatus: string) {
    super(
      {
        code: 'INVALID_ORDER_STATUS',
        message: `Invalid order status: expected ${requiredStatus}, got ${currentStatus}`,
        details: { currentStatus, requiredStatus },
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class MissingIdempotencyKeyError extends HttpException {
  constructor() {
    super(
      {
        code: 'MISSING_IDEMPOTENCY_KEY',
        message: 'Idempotency-Key header is required',
        details: {},
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

export class MissingIfMatchError extends HttpException {
  constructor() {
    super(
      {
        code: 'MISSING_IF_MATCH',
        message: 'If-Match header is required',
        details: {},
      },
      HttpStatus.BAD_REQUEST,
    );
  }
}

