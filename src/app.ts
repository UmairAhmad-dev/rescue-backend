import express from "express";
import helmet from "helmet";
import cors from "cors";
import { healthRouter } from "./modules/health/router.js";
import { handleError, notFound } from "./platform/http/errors.js";

export function createApp(origins: string[], portal?: express.Router) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api/v1/health", healthRouter);
  if (portal) app.use("/api/v1", portal);
  app.use(notFound);
  app.use(handleError);
  return app;
}
