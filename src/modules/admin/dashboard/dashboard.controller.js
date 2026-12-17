import asyncHandler from "../../../utils/asyncHandler.js";
import { getDashboardStats } from "./dashboard.service.js";

export const dashboard = asyncHandler(async (req, res) => {
  const data = await getDashboardStats();
  res.status(200).json({
    success: true,
    message: "Dashboard statistics retrieved successfully",
    data,
  });
});
