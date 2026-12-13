
import multer from "multer";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import ApiError from "../utils/ApiError.js";

const uploadDirectory = path.resolve("uploads");

fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedTypes = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const storage = multer.diskStorage({
  destination: (req, file, callback) => {
    callback(null, uploadDirectory);
  },

  filename: (req, file, callback) => {
    const extension = allowedTypes[file.mimetype];

    const filename =
      `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${extension}`;

    callback(null, filename);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 3,
  },

  fileFilter: (req, file, callback) => {
    if (!allowedTypes[file.mimetype]) {
      return callback(
        ApiError.badRequest(
          "Only JPEG, PNG and WebP images are allowed",
          "INVALID_FILE_TYPE"
        )
      );
    }

    callback(null, true);
  },
});

export const uploadAvatar = upload.single("avatar");

export const uploadEmergencyImages = upload.array("images", 3);
