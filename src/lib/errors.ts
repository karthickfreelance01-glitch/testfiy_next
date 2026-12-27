/** Typed application errors. Route handlers turn these into JSON responses. */
export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, "BAD_REQUEST", message, details);
export const validationError = (message: string, details?: unknown) =>
  new AppError(422, "VALIDATION_ERROR", message, details);
export const unauthorized = (message = "Please log in to continue.") =>
  new AppError(401, "UNAUTHORIZED", message);
export const forbidden = (message = "You do not have permission to do this.") =>
  new AppError(403, "FORBIDDEN", message);
export const notFound = (what = "Record") => new AppError(404, "NOT_FOUND", `${what} not found.`);
export const conflict = (message: string) => new AppError(409, "CONFLICT", message);
export const tooManyRequests = (message = "Too many attempts. Please wait a minute and try again.") =>
  new AppError(429, "TOO_MANY_REQUESTS", message);
