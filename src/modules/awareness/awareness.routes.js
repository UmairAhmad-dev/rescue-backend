
import express from "express";

import { validate } from "../../middleware/validate.js";

import {
  listAwarenessArticles,
  getAwarenessArticle,
} from "./awareness.controller.js";

import {
  articleIdRules,
  articleListRules,
} from "./awareness.validators.js";

const router = express.Router();

router.get(
  "/",
  validate(articleListRules),
  listAwarenessArticles
);

router.get(
  "/:id",
  validate(articleIdRules),
  getAwarenessArticle
);

export default router;
