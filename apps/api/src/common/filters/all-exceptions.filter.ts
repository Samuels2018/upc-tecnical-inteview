import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@upc/contracts';
import type { Request, Response } from 'express';

/**
 * Maps every unhandled error to the shared `apiError` contract:
 * `{ statusCode, message, error?, details?, timestamp, path }`.
 *
 * `details` keeps the technical message so the frontend can show the real cause
 * (Zod issues, SQL constraint names, etc.) instead of a generic string.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { statusCode, message, error, details } = this.toError(exception);

    if (statusCode >= 500) {
      this.logger.error(
        `${request.method} ${request.url} → ${statusCode}: ${message}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ApiError = {
      statusCode,
      message,
      ...(error !== undefined ? { error } : {}),
      ...(details !== undefined ? { details } : {}),
      timestamp: new Date().toISOString(),
      path: request.url,
    };

    response.status(statusCode).json(body);
  }

  private toError(exception: unknown): {
    statusCode: number;
    message: string;
    error?: string;
    details?: unknown;
  } {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const payload = exception.getResponse();

      if (typeof payload === 'string') {
        return { statusCode, message: payload, error: exception.name };
      }

      if (typeof payload === 'object' && payload !== null) {
        const record = payload as Record<string, unknown>;
        const rawMessage = record.message ?? exception.message;
        const message = Array.isArray(rawMessage) ? 'Validation failed' : String(rawMessage);
        const details = Array.isArray(rawMessage)
          ? rawMessage
          : (record.details as unknown | undefined);

        return {
          statusCode,
          message,
          error: typeof record.error === 'string' ? record.error : exception.name,
          ...(details !== undefined ? { details } : {}),
        };
      }

      return { statusCode, message: exception.message, error: exception.name };
    }

    if (exception instanceof Error) {
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: exception.message,
        error: exception.name,
      };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal server error',
      error: 'Error',
    };
  }
}
