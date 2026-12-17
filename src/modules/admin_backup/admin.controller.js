
import asyncHandler from "../../utils/asyncHandler.js";

import {
  getDashboardStats,
  getAllEmergencies,
  getEmergencyDetails,
  updateEmergencyStatus,
  getAllCitizens,
  getCitizenDetails,
  getAllAwarenessArticles,
  createAwarenessArticle,
  updateAwarenessArticle,
  approveAwarenessArticle,
  publishAwarenessArticle,
  unpublishAwarenessArticle,
  deleteAwarenessArticle,
} from "./admin.service.js";

export const dashboard = asyncHandler(async (req, res) => {
  const data = await getDashboardStats();

  res.status(200).json({
    success: true,
    message: "Dashboard statistics retrieved successfully",
    data,
  });
});

export const getEmergencies = asyncHandler(async (req, res) => {
  const data = await getAllEmergencies(req.query);

  res.status(200).json({
    success: true,
    message: "Emergencies retrieved successfully",
    data,
  });
});

export const getEmergency = asyncHandler(async (req, res) => {
  const data = await getEmergencyDetails(req.params.id);

  res.status(200).json({
    success: true,
    message: "Emergency details retrieved successfully",
    data,
  });
});

export const changeEmergencyStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;

  if (!status || typeof status !== "string") {
    return res.status(400).json({
      success: false,
      error: {
        code: "STATUS_REQUIRED",
        message: "A valid emergency status is required",
      },
    });
  }

  const data = await updateEmergencyStatus(
    req.params.id,
    status,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: data.message,
    data,
  });
});

// CITIZENS

export const getCitizens = asyncHandler(async (req, res) => {
  const data = await getAllCitizens(req.query);

  res.status(200).json({
    success: true,
    message: "Citizens retrieved successfully",
    data,
  });
});

export const getCitizen = asyncHandler(async (req, res) => {
  const data = await getCitizenDetails(req.params.id);

  res.status(200).json({
    success: true,
    message: "Citizen details retrieved successfully",
    data,
  });
});

// AWARENESS ARTICLES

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
  const data = await approveAwarenessArticle(
    req.params.id,
    req.user.id
  );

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
