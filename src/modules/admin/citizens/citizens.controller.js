import asyncHandler from "../../../utils/asyncHandler.js";
import {
  getAllCitizens,
  getCitizenDetails,
} from "./citizens.service.js";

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
