export interface FieldError {
  field: string;
  message: string;
  code?: string;
}

export interface AppErrorOptions {
  code: string;
  title: string;
  statusCode: number;
  detail: string;
  errors?: FieldError[];
  cause?: unknown;
}

export class AppError extends Error {
  public readonly code: string;
  public readonly title: string;
  public readonly statusCode: number;
  public readonly detail: string;
  public readonly errors?: FieldError[];
  public readonly isOperational = true;

  constructor(options: AppErrorOptions) {
    super(options.detail, { cause: options.cause });
    this.name = this.constructor.name;
    this.code = options.code;
    this.title = options.title;
    this.statusCode = options.statusCode;
    this.detail = options.detail;
    this.errors = options.errors;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class BadRequestError extends AppError {
  constructor(detail = 'The request is invalid.', errors?: FieldError[]) {
    super({
      code: 'BAD_REQUEST',
      title: 'Bad Request',
      statusCode: 400,
      detail,
      errors,
    });
  }
}

export class ValidationError extends AppError {
  constructor(errors: FieldError[], detail = 'Request validation failed.') {
    super({
      code: 'VALIDATION_ERROR',
      title: 'Validation Failed',
      statusCode: 400,
      detail,
      errors,
    });
  }
}

export class UnauthorizedError extends AppError {
  constructor(detail = 'Authentication is required.') {
    super({
      code: 'UNAUTHORIZED',
      title: 'Unauthorized',
      statusCode: 401,
      detail,
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(detail = 'You do not have permission to perform this action.') {
    super({
      code: 'FORBIDDEN',
      title: 'Forbidden',
      statusCode: 403,
      detail,
    });
  }
}

export class NotFoundError extends AppError {
  constructor(detail = 'The requested resource was not found.') {
    super({
      code: 'NOT_FOUND',
      title: 'Not Found',
      statusCode: 404,
      detail,
    });
  }
}

export class ConflictError extends AppError {
  constructor(detail = 'The request conflicts with the current state of the resource.') {
    super({
      code: 'CONFLICT',
      title: 'Conflict',
      statusCode: 409,
      detail,
    });
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(detail = 'The service is temporarily unavailable.') {
    super({
      code: 'SERVICE_UNAVAILABLE',
      title: 'Service Unavailable',
      statusCode: 503,
      detail,
    });
  }
}
