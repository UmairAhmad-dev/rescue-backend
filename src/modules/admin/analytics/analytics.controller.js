
import asyncHandler from "../../../utils/asyncHandler.js";
import { getAnalyticsOverview } from "./analytics.service.js";

export const analyticsOverview = asyncHandler(async (req, res) => {
  const data = await getAnalyticsOverview();

  res.status(200).json({
    success: true,
    message: "Analytics retrieved successfully",
    data,
  });
});
