import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { ErrorResponseDto } from './error-response.dto';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let errorResponse: ErrorResponseDto;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'object' && exceptionResponse !== null) {
        const errorData = exceptionResponse as {
          code?: string;
          message?: string;
          details?: Record<string, any>;
        };

        errorResponse = {
          code: errorData.code || 'HTTP_EXCEPTION',
          message: errorData.message || exception.message,
          timestamp: new Date().toISOString(),
          path: request.url,
          details: errorData.details || {},
        };
      } else {
        errorResponse = {
          code: 'HTTP_EXCEPTION',
          message: exception.message,
          timestamp: new Date().toISOString(),
          path: request.url,
        };
      }
    } else {
      errorResponse = {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        timestamp: new Date().toISOString(),
        path: request.url,
      };
    }

    response.status(status).json({ error: errorResponse });
  }
}

