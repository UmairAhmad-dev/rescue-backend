
import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  getPublishedArticles,
  getPublishedArticleById,
} from "./awareness.service.js";

export const listAwarenessArticles = asyncHandler(
  async (req, res) => {
    const result = await getPublishedArticles({
      category: req.query.category,
      language: req.query.language || "en",
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 10,
    });

    sendSuccess(res, {
      message: "Awareness articles retrieved successfully",
      data: result,
    });
  }
);

export const getAwarenessArticle = asyncHandler(
  async (req, res) => {
    const article = await getPublishedArticleById(req.params.id);

    sendSuccess(res, {
      message: "Awareness article retrieved successfully",
      data: article,
    });
  }
);
