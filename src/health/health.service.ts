import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/typeorm';
import { Connection } from 'typeorm';
import { Inject } from '@nestjs/common';
import { Redis } from 'ioredis';

@Injectable()
export class HealthService {
  constructor(
    @InjectConnection()
    private readonly connection: Connection,
    @Inject('REDIS_CLIENT')
    private readonly redis: Redis,
  ) {}

  async checkReadiness(): Promise<{
    status: 'ready' | 'not_ready';
    checks: {
      database: 'up' | 'down';
      redis: 'up' | 'down';
    };
  }> {
    const checks = {
      database: 'down' as 'up' | 'down',
      redis: 'down' as 'up' | 'down',
    };

    // Check database
    try {
      await this.connection.query('SELECT 1');
      checks.database = 'up';
    } catch (error) {
      checks.database = 'down';
    }

    // Check Redis
    try {
      await this.redis.ping();
      checks.redis = 'up';
    } catch (error) {
      checks.redis = 'down';
    }

    const status =
      checks.database === 'up' && checks.redis === 'up' ? 'ready' : 'not_ready';

    return { status, checks };
  }
}

