
import { validationResult } from "express-validator";
import fs from "fs/promises";
import ApiError from "../utils/ApiError.js";

export const validate = (rules) => [
  ...rules,

  async (req, res, next) => {
    const result = validationResult(req);

    if (result.isEmpty()) {
      return next();
    }

    // Remove uploaded files if request validation fails.
    const files = req.files || (req.file ? [req.file] : []);

    await Promise.all(
      files.map(async (file) => {
        try {
          await fs.unlink(file.path);
        } catch (error) {
          if (error.code !== "ENOENT") {
            console.error("Could not remove invalid upload:", error);
          }
        }
      })
    );

    const details = result.array().map((error) => ({
      field: error.path,
      message: error.msg,
    }));

    next(ApiError.validation(details));
  },
];
