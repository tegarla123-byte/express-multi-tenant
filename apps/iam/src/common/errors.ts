export interface FieldError {
  field: string;
  message: string;
  code?: string;
}

export class IamAppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    public readonly title: string,
    public readonly detail: string,
    public readonly errors?: FieldError[],
  ) {
    super(detail);
    this.name = this.constructor.name;
  }
}

export class BadRequestError extends IamAppError {
  constructor(detail: string, errors?: FieldError[]) {
    super(400, 'BAD_REQUEST', 'Bad Request', detail, errors);
  }
}

export class UnauthorizedError extends IamAppError {
  constructor(detail = 'Authentication is required.') {
    super(401, 'UNAUTHORIZED', 'Unauthorized', detail);
  }
}

export class ForbiddenError extends IamAppError {
  constructor(detail = 'Access denied.') {
    super(403, 'FORBIDDEN', 'Forbidden', detail);
  }
}

export class NotFoundError extends IamAppError {
  constructor(detail = 'Resource not found.') {
    super(404, 'NOT_FOUND', 'Not Found', detail);
  }
}
