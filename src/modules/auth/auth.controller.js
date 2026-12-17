import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  registerCitizen,
  loginCitizen,
  loginAdmin,
  loginHospital,
} from "./auth.service.js";

export const register = asyncHandler(async (req, res) => {
  const result = await registerCitizen(req.body);
  sendSuccess(res, {
    statusCode: 201,
    message: "Citizen registered successfully",
    data: result,
  });
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginCitizen(req.body.identifier, req.body.password);
  sendSuccess(res, { message: "Login successful", data: result });
});

export const adminLogin = asyncHandler(async (req, res) => {
  const result = await loginAdmin(req.body.identifier, req.body.password);
  sendSuccess(res, { message: "Administrator login successful", data: result });
});

export const hospitalLogin = asyncHandler(async (req, res) => {
  const result = await loginHospital(req.body.identifier, req.body.password);
  sendSuccess(res, { message: "Hospital login successful", data: result });
});
