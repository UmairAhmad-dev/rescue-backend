import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export const notFound: RequestHandler = (_req, res) => {
  res.status(404).json({ error: { code: "NOT_FOUND", message: "Route not found." } });
};

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof ZodError) {
    const issue = error.issues[0]!;
    res.status(422).json({ error: { code: "INVALID_INPUT", message: issue.path.join(".") + " " + issue.message } });
    return;
  }
  if (["23505","23514","23503","40001","40P01"].includes(error?.code)) {
    res.status(409).json({ error: { code: "CONFLICT", message: "Conflicting record. Refresh and check your changes." } });
    return;
  }

  switch (error?.type) {
    case "entity.parse.failed":
      res.status(400).json({ error: { code: "INVALID_JSON", message: "Check the JSON body." } });
      return;
    case "entity.too.large":
      res.status(413).json({ error: { code: "BODY_TOO_LARGE", message: "Reduce the request size." } });
      return;
    case "charset.unsupported":
    case "encoding.unsupported":
      res.status(415).json({ error: { code: "UNSUPPORTED_ENCODING", message: "Use UTF-8 JSON." } });
      return;
    default:
      console.error("Unexpected request error");
      res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Internal server error." } });
  }
};
