
import prisma from "../config/prisma.js";
import ApiError from "../utils/ApiError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { verifyToken } from "../utils/jwt.js";

export const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");

  if (scheme !== "Bearer" || !token) {
    throw ApiError.unauthorized(
      "Authentication token is missing",
      "TOKEN_MISSING"
    );
  }

  let payload;

  try {
    payload = verifyToken(token);
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      throw ApiError.unauthorized(
        "Your session has expired. Please log in again.",
        "TOKEN_EXPIRED"
      );
    }

    throw ApiError.unauthorized(
      "Invalid authentication token",
      "TOKEN_INVALID"
    );
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: {
      id: true,
      role: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) {
    throw ApiError.unauthorized(
      "Account not found or disabled",
      "ACCOUNT_UNAVAILABLE"
    );
  }

  req.user = {
    id: user.id,
    role: user.role,
  };

  next();
});

export const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(
        ApiError.forbidden(
          "You do not have permission to access this resource",
          "FORBIDDEN"
        )
      );
    }

    next();
  };
};
