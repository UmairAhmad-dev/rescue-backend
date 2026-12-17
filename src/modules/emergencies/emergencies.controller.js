
import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  createEmergency,
  syncOfflineEmergency,
  getEmergencyHistory,
  getEmergencyById,
  getEmergencyStatus,
  cancelEmergency,
} from "./emergencies.service.js";

// ======================================================
// ONLINE SOS SUBMISSION
// ======================================================

export const submitEmergency = asyncHandler(async (req, res) => {
  // Temporary diagnostic: checks consent before service processing.
  console.log("SOS CONTROLLER CONSENT CHECK:", {
    reportingType: req.body?.reportingType,
    medicalInfoConsent: req.body?.medicalInfoConsent,
    consentType: typeof req.body?.medicalInfoConsent,
  });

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

// ======================================================
// OFFLINE SOS SYNCHRONIZATION
// ======================================================

export const syncMyOfflineEmergency = asyncHandler(async (req, res) => {
  const emergency = await syncOfflineEmergency(
    req.user.id,
    req.body,
    req.files || []
  );

  let message = "Offline emergency synchronized successfully";

  if (emergency.offlineCallStatus === "REPORTED") {
    message =
      "Offline emergency synchronized. Citizen reported the emergency by calling 1122. No duplicate dispatch request was created.";
  } else if (emergency.offlineCallStatus === "NOT_REPORTED") {
    message =
      "Offline emergency synchronized successfully and marked eligible for dispatch.";
  } else if (emergency.offlineCallStatus === "UNKNOWN") {
    message =
      "Offline emergency synchronized. Call status is unknown and requires verification before dispatch.";
  }

  sendSuccess(res, {
    statusCode: 201,
    message,
    data: emergency,
  });
});

// ======================================================
// CITIZEN EMERGENCY HISTORY
// ======================================================

export const listMyEmergencies = asyncHandler(async (req, res) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;

  const result = await getEmergencyHistory(
    req.user.id,
    page,
    limit
  );

  sendSuccess(res, {
    message: "Emergency history retrieved successfully",
    data: result,
  });
});

// ======================================================
// GET EMERGENCY DETAILS
// ======================================================

export const getMyEmergency = asyncHandler(async (req, res) => {
  const emergency = await getEmergencyById(
    req.user.id,
    req.params.id
  );

  sendSuccess(res, {
    message: "Emergency details retrieved successfully",
    data: emergency,
  });
});

// ======================================================
// GET EMERGENCY STATUS
// ======================================================

export const getMyEmergencyStatus = asyncHandler(async (req, res) => {
  const emergency = await getEmergencyStatus(
    req.user.id,
    req.params.id
  );

  sendSuccess(res, {
    message: "Emergency status retrieved successfully",
    data: emergency,
  });
});

// ======================================================
// CANCEL EMERGENCY
// ======================================================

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
