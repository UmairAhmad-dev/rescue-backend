
import express from "express";
import { analyticsOverview } from "./analytics.controller.js";

const router = express.Router();

router.get("/overview", analyticsOverview);

export default router;
