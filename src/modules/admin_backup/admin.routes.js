
import express from "express";

import {
  dashboard,
  getEmergencies,
  getEmergency,
  changeEmergencyStatus,
  getCitizens,
  getCitizen,
  getAwarenessArticles,
  createArticle,
  updateArticle,
  approveArticle,
  publishArticle,
  unpublishArticle,
  deleteArticle,
} from "./admin.controller.js";

const router = express.Router();

// DASHBOARD
router.get("/dashboard", dashboard);

// EMERGENCIES
router.get("/emergencies", getEmergencies);
router.get("/emergencies/:id", getEmergency);
router.patch("/emergencies/:id/status", changeEmergencyStatus);

// CITIZENS
router.get("/citizens", getCitizens);
router.get("/citizens/:id", getCitizen);

// AWARENESS MANAGEMENT
router.get("/awareness", getAwarenessArticles);
router.post("/awareness", createArticle);
router.put("/awareness/:id", updateArticle);
router.patch("/awareness/:id/approve", approveArticle);
router.patch("/awareness/:id/publish", publishArticle);
router.patch("/awareness/:id/unpublish", unpublishArticle);
router.delete("/awareness/:id", deleteArticle);

export default router;
