
class ApiError extends Error {
  constructor(statusCode, message, code = "ERROR", details = null) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(message, code = "BAD_REQUEST", details = null) {
    return new ApiError(400, message, code, details);
  }

  static unauthorized(message = "Authentication required", code = "UNAUTHORIZED") {
    return new ApiError(401, message, code);
  }

  static forbidden(message = "Access denied", code = "FORBIDDEN") {
    return new ApiError(403, message, code);
  }

  static notFound(message = "Resource not found", code = "NOT_FOUND") {
    return new ApiError(404, message, code);
  }

  static conflict(message = "Resource already exists", code = "CONFLICT") {
    return new ApiError(409, message, code);
  }

  static validation(details, message = "Validation failed") {
    return new ApiError(422, message, "VALIDATION_ERROR", details);
  }

  static tooManyRequests() {
    return new ApiError(429, "Too many requests. Try again later.", "RATE_LIMITED");
  }
}

export default ApiError;
