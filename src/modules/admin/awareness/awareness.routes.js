import express from "express";
import {
  getAwarenessArticles,
  createArticle,
  updateArticle,
  approveArticle,
  publishArticle,
  unpublishArticle,
  deleteArticle,
} from "./awareness.controller.js";

const router = express.Router();

router.get("/", getAwarenessArticles);
router.post("/", createArticle);
router.put("/:id", updateArticle);
router.patch("/:id/approve", approveArticle);
router.patch("/:id/publish", publishArticle);
router.patch("/:id/unpublish", unpublishArticle);
router.delete("/:id", deleteArticle);

export default router;
