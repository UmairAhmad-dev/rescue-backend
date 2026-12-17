import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import { findHospitals } from "./hospital-finder.service.js";

export const searchHospitals = asyncHandler(
  async (req, res) => {
    const {
      city,
      q,
      lat,
      lon,
      radius,
      limit,
    } = req.query;

    const result = await findHospitals({
      city,
      q,
      lat,
      lon,
      radius,
      limit,
    });

    sendSuccess(res, {
      message: "Hospitals retrieved successfully",
      data: result,
    });
  }
);