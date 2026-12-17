import asyncHandler from "../../../utils/asyncHandler.js";
import {
  getAllAwarenessArticles,
  createAwarenessArticle,
  updateAwarenessArticle,
  approveAwarenessArticle,
  publishAwarenessArticle,
  unpublishAwarenessArticle,
  deleteAwarenessArticle,
} from "./awareness.service.js";

export const getAwarenessArticles = asyncHandler(async (req, res) => {
  const data = await getAllAwarenessArticles(req.query);
  res.status(200).json({
    success: true,
    message: "Awareness articles retrieved successfully",
    data,
  });
});

export const createArticle = asyncHandler(async (req, res) => {
  const data = await createAwarenessArticle(req.body);
  res.status(201).json({
    success: true,
    message: "Awareness article created successfully",
    data,
  });
});

export const updateArticle = asyncHandler(async (req, res) => {
  const data = await updateAwarenessArticle(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: "Awareness article updated successfully",
    data,
  });
});

export const approveArticle = asyncHandler(async (req, res) => {
  const data = await approveAwarenessArticle(req.params.id, req.user.id);
  res.status(200).json({
    success: true,
    message: "Awareness article approved successfully",
    data,
  });
});

export const publishArticle = asyncHandler(async (req, res) => {
  const data = await publishAwarenessArticle(req.params.id);
  res.status(200).json({
    success: true,
    message: "Awareness article published successfully",
    data,
  });
});

export const unpublishArticle = asyncHandler(async (req, res) => {
  const data = await unpublishAwarenessArticle(req.params.id);
  res.status(200).json({
    success: true,
    message: "Awareness article unpublished successfully",
    data,
  });
});

export const deleteArticle = asyncHandler(async (req, res) => {
  const data = await deleteAwarenessArticle(req.params.id);
  res.status(200).json({
    success: true,
    message: "Awareness article deleted successfully",
    data,
  });
});
