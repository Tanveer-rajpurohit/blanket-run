export class AppError extends Error {
  status: number;
  code: string;
  fields?: Record<string, string>;
  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
export function rule(
  condition: unknown,
  message: string,
  status = 409,
  code = status === 403 ? "FORBIDDEN" : "CONFLICT",
): asserts condition {
  if (!condition)
    throw new AppError(status, code, message);
}
export function notFound(message = "This record was not found."): never {
  throw new AppError(404, "NOT_FOUND", message);
}
