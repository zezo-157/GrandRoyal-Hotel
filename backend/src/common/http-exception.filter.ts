import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Response } from 'express';
import { QueryFailedError } from 'typeorm';

const CODE_BY_STATUS: Record<number, string> = {
  400: 'VALIDATION_ERROR', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 429: 'TOO_MANY_REQUESTS',
};

/** Every error becomes { statusCode, code, message, details? } — the frontend's ApiError format. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong on the server.';
    let details: unknown;

    if (error instanceof HttpException) {
      statusCode = error.getStatus();
      const body = error.getResponse();
      code = CODE_BY_STATUS[statusCode] ?? 'ERROR';
      if (typeof body === 'string') message = body;
      else {
        const b = body as Record<string, unknown>;
        if (typeof b['code'] === 'string') code = b['code'];
        if (Array.isArray(b['message'])) { message = 'Validation failed.'; details = b['message']; }
        else if (typeof b['message'] === 'string') message = b['message'];
        if (b['details'] !== undefined) details = b['details'];
      }
    } else if (error instanceof QueryFailedError) {
      const pg = error as QueryFailedError & { code?: string };
      if (pg.code === '23505') { statusCode = 409; code = 'CONFLICT'; message = 'This record already exists.'; }
      else if (pg.code === '23P01') { statusCode = 409; code = 'ROOM_UNAVAILABLE'; message = 'The room is already booked for these dates.'; }
      else if (pg.code === '23503') { statusCode = 400; code = 'VALIDATION_ERROR'; message = 'A referenced record does not exist.'; }
      else this.logger.error(error.message, error.stack);
    } else {
      this.logger.error(error instanceof Error ? error.message : String(error), error instanceof Error ? error.stack : undefined);
    }
    res.status(statusCode).json({ statusCode, code, message, ...(details !== undefined && { details }) });
  }
}
