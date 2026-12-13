
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import prisma from "./config/prisma.js";

import routes from "./modules/index.js";
import { globalLimiter } from "./middleware/rateLimiter.js";
import {
  notFound,
  errorHandler,
} from "./middleware/errorHandler.js";

const app = express();

app.disable("x-powered-by");

app.use(helmet({
  crossOriginResourcePolicy: {
    policy: "cross-origin",
  },
}));

app.use(cors());

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(morgan("dev"));

app.use("/api", globalLimiter);

app.use("/uploads", express.static("uploads"));

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Rescue 1122 Backend API",
    status: "running",
  });
});

app.get("/api/health", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      message: "Backend is running",
      database: "connected",
    });
  } catch (error) {
    console.error("Database connection error:", error);

    res.status(503).json({
      success: false,
      message: "Backend is running but database connection failed",
      database: "disconnected",
    });
  }
});

app.use("/api", routes);

app.use(notFound);
app.use(errorHandler);

export default app;
