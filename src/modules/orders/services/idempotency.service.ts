import { Injectable, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { IdempotencyKey } from '../entities/idempotency-key.entity';
import { Redis } from 'ioredis';
import { IdempotencyKeyConflictError } from '../../../common/errors/custom-errors';

@Injectable()
export class IdempotencyService {
  constructor(
    @InjectRepository(IdempotencyKey)
    private readonly idempotencyKeyRepository: Repository<IdempotencyKey>,
    @Inject('REDIS_CLIENT')
    private readonly redis: Redis,
  ) {}

  async getCachedResponse(
    tenantId: string,
    key: string,
  ): Promise<Record<string, any> | null> {
    // Try Redis first (TTL: 1 hour)
    const cached = await this.redis.get(`idempotency:${tenantId}:${key}`);
    if (cached) {
      return JSON.parse(cached);
    }

    // Fallback to database
    const record = await this.idempotencyKeyRepository.findOne({
      where: { tenantId, key },
    });

    if (record) {
      // Cache in Redis for future requests
      await this.redis.setex(
        `idempotency:${tenantId}:${key}`,
        3600, // 1 hour
        JSON.stringify(record.responseJson),
      );
      return record.responseJson;
    }

    return null;
  }

  async storeResponse(
    tenantId: string,
    key: string,
    requestBody: Record<string, any>,
    response: Record<string, any>,
  ): Promise<void> {
    const responseJson = {
      ...response,
      _requestBody: requestBody, // Store request body for conflict detection
    };

    // Store in Redis (TTL: 1 hour)
    await this.redis.setex(
      `idempotency:${tenantId}:${key}`,
      3600,
      JSON.stringify(responseJson),
    );

    // Also store in database for persistence
    const record = this.idempotencyKeyRepository.create({
      tenantId,
      key,
      responseJson,
    });

    await this.idempotencyKeyRepository.save(record);
  }

  async checkConflict(
    tenantId: string,
    key: string,
    requestBody: Record<string, any>,
  ): Promise<void> {
    const cached = await this.getCachedResponse(tenantId, key);
    if (cached && cached._requestBody) {
      const storedBody = cached._requestBody;
      if (JSON.stringify(storedBody) !== JSON.stringify(requestBody)) {
        throw new IdempotencyKeyConflictError();
      }
    }
  }
}

