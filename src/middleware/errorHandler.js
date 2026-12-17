
import { Prisma } from "@prisma/client";
import multer from "multer";
import ApiError from "../utils/ApiError.js";

export const notFound = (req, res, next) => {
  next(
    ApiError.notFound(
      `Route not found: ${req.method} ${req.originalUrl}`,
      "ROUTE_NOT_FOUND"
    )
  );
};

export const errorHandler = (error, req, res, next) => {
  let statusCode = 500;
  let code = "INTERNAL_ERROR";
  let message = "Something went wrong. Please try again.";
  let details = null;

  if (error instanceof ApiError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (
    error instanceof Prisma.PrismaClientKnownRequestError
  ) {
    if (error.code === "P2002") {
      statusCode = 409;
      code = "DUPLICATE_RESOURCE";
      message = "A record with this information already exists.";
    } else if (error.code === "P2025") {
      statusCode = 404;
      code = "NOT_FOUND";
      message = "The requested record was not found.";
    } else if (error.code === "P2003") {
      statusCode = 400;
      code = "INVALID_RELATION";
      message = "The related record does not exist.";
    }
  } else if (error instanceof multer.MulterError) {
    statusCode = 400;
    code = "UPLOAD_ERROR";
    message =
      error.code === "LIMIT_FILE_SIZE"
        ? "Image size must not exceed 5 MB."
        : error.message;
  } else if (error.type === "entity.parse.failed") {
    statusCode = 400;
    code = "INVALID_JSON";
    message = "Request body contains invalid JSON.";
  } else if (
    Number.isInteger(error.statusCode) &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
  ) {
    // Handle service errors that use statusCode without ApiError.
    statusCode = error.statusCode;
    code =
      error.code ||
      (statusCode === 503
        ? "SERVICE_UNAVAILABLE"
        : "REQUEST_ERROR");
    message = error.message || message;
    details = error.details || null;
  }

  if (statusCode >= 500) {
    console.error(error);
  }

  const response = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (details) {
    response.error.details = details;
  }

  if (process.env.NODE_ENV !== "production" && statusCode >= 500) {
    response.error.stack = error.stack;
  }

  return res.status(statusCode).json(response);
};
