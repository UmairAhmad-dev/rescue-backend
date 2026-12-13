
import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  createEmergency,
  getEmergencyHistory,
  getEmergencyById,
  getEmergencyStatus,
  cancelEmergency,
} from "./emergencies.service.js";

export const submitEmergency = asyncHandler(async (req, res) => {
  const emergency = await createEmergency(
    req.user.id,
    req.body,
    req.files || []
  );

  sendSuccess(res, {
    statusCode: 201,
    message: "Emergency request submitted successfully",
    data: emergency,
  });
});

export const listMyEmergencies = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;

  const result = await getEmergencyHistory(req.user.id, page, limit);

  sendSuccess(res, {
    message: "Emergency history retrieved successfully",
    data: result,
  });
});

export const getMyEmergency = asyncHandler(async (req, res) => {
  const emergency = await getEmergencyById(req.user.id, req.params.id);

  sendSuccess(res, {
    message: "Emergency details retrieved successfully",
    data: emergency,
  });
});

export const getMyEmergencyStatus = asyncHandler(async (req, res) => {
  const emergency = await getEmergencyStatus(req.user.id, req.params.id);

  sendSuccess(res, {
    message: "Emergency status retrieved successfully",
    data: emergency,
  });
});

export const cancelMyEmergency = asyncHandler(async (req, res) => {
  const emergency = await cancelEmergency(
    req.user.id,
    req.params.id,
    req.body.reason
  );

  sendSuccess(res, {
    message: "Emergency cancelled successfully",
    data: emergency,
  });
});
