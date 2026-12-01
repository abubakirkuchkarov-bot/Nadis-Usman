/** Business errors carry a stable code the UI translates. */
export class AppError extends Error {
  constructor(
    public code: string,
    public status = 400,
    public details?: Record<string, unknown>,
  ) {
    super(code);
  }
}

export const Errors = {
  outOfStock: (details?: Record<string, unknown>) => new AppError("OUT_OF_STOCK", 409, details),
  notFound: (what = "NOT_FOUND") => new AppError(what, 404),
  invalid: (code = "INVALID_INPUT", details?: Record<string, unknown>) => new AppError(code, 422, details),
  unauthorized: () => new AppError("UNAUTHORIZED", 401),
  forbidden: () => new AppError("FORBIDDEN", 403),
  rateLimited: () => new AppError("RATE_LIMITED", 429),
};
