import { query, validationResult } from "express-validator";

export const searchHospitalValidators = [
  query("city")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("City must be between 2 and 100 characters."),

  query("q")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Search text must be between 2 and 100 characters."),

  query("lat")
    .optional()
    .isFloat({ min: -90, max: 90 })
    .withMessage("Latitude must be between -90 and 90.")
    .toFloat(),

  query("lon")
    .optional()
    .isFloat({ min: -180, max: 180 })
    .withMessage("Longitude must be between -180 and 180.")
    .toFloat(),

  query("radius")
    .optional()
    .isInt({ min: 1000, max: 50000 })
    .withMessage("Radius must be between 1000 and 50000 meters.")
    .toInt(),

  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("Limit must be between 1 and 50.")
    .toInt(),

  (req, res, next) => {
    const errors = validationResult(req);

    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid hospital search parameters.",
          details: errors.array(),
        },
      });
    }

    const hasLat = req.query.lat !== undefined;
    const hasLon = req.query.lon !== undefined;

    if (hasLat !== hasLon) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Both latitude and longitude are required together.",
        },
      });
    }

    if (!hasLat && !req.query.city) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Provide a city or GPS coordinates.",
        },
      });
    }

    next();
  },
];