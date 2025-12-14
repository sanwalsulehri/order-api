import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { correlationIdStorage } from './correlation-id.interceptor';

@Injectable()
export class ResponseHeaderInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const response = context.switchToHttp().getResponse();
    const correlationId = correlationIdStorage.getStore();

    return next.handle().pipe(
      tap(() => {
        if (correlationId) {
          response.setHeader('X-Request-ID', correlationId);
        }
      }),
    );
  }
}

