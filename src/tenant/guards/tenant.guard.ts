import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';

@Injectable()
export class TenantGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();

    // Extract tenant from X-Tenant-Id header (simpler for exercise)
    // In production, extract from JWT token
    const tenantId = request.headers['x-tenant-id'] as string;

    if (!tenantId) {
      throw new UnauthorizedException('Missing tenant identification');
    }

    request.tenantId = tenantId;
    return true;
  }
}

