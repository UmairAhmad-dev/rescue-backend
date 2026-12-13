
import fs from "fs/promises";
import path from "path";

import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";

const profileSelect = {
  id: true,
  fullName: true,
  address: true,
  emergencyContactNumber: true,
  profileImageUrl: true,
  createdAt: true,
  updatedAt: true,

  user: {
    select: {
      id: true,
      email: true,
      phone: true,
      role: true,
    },
  },
};

export const getProfile = async (userId) => {
  const citizen = await prisma.citizen.findUnique({
    where: { userId },
    select: profileSelect,
  });

  if (!citizen) {
    throw ApiError.notFound(
      "Citizen profile not found",
      "CITIZEN_NOT_FOUND"
    );
  }

  return citizen;
};

export const updateProfile = async (userId, input) => {
  const data = {};

  if (input.fullName !== undefined) {
    data.fullName = input.fullName.trim();
  }

  if (input.address !== undefined) {
    data.address = input.address.trim();
  }

  if (input.emergencyContactNumber !== undefined) {
    data.emergencyContactNumber =
      input.emergencyContactNumber.trim() || null;
  }

  if (Object.keys(data).length === 0) {
    throw ApiError.badRequest(
      "No profile fields were provided",
      "NO_CHANGES"
    );
  }

  const citizen = await prisma.citizen.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!citizen) {
    throw ApiError.notFound(
      "Citizen profile not found",
      "CITIZEN_NOT_FOUND"
    );
  }

  return prisma.citizen.update({
    where: { userId },
    data,
    select: profileSelect,
  });
};


const deleteLocalProfileImage = async (imageUrl) => {
  if (!imageUrl || !imageUrl.startsWith("/uploads/")) {
    return;
  }

  const filename = path.basename(imageUrl);
  const filePath = path.resolve("uploads", filename);

  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Could not delete old profile image:", error);
    }
  }
};

export const uploadProfileImage = async (userId, file) => {
  if (!file) {
    throw ApiError.badRequest(
      "Please select a profile picture",
      "PROFILE_IMAGE_REQUIRED"
    );
  }

  const citizen = await prisma.citizen.findUnique({
    where: { userId },
    select: { id: true, profileImageUrl: true },
  });

  if (!citizen) {
    await deleteLocalProfileImage(`/uploads/${file.filename}`);
    throw ApiError.notFound(
      "Citizen profile not found",
      "CITIZEN_NOT_FOUND"
    );
  }

  const imageUrl = `/uploads/${file.filename}`;

  try {
    const updatedCitizen = await prisma.citizen.update({
      where: { userId },
      data: { profileImageUrl: imageUrl },
      select: {
        id: true,
        fullName: true,
        profileImageUrl: true,
        updatedAt: true,
      },
    });

    if (
      citizen.profileImageUrl &&
      citizen.profileImageUrl !== imageUrl
    ) {
      await deleteLocalProfileImage(citizen.profileImageUrl);
    }

    return updatedCitizen;
  } catch (error) {
    await deleteLocalProfileImage(imageUrl);
    throw error;
  }
};

export const removeProfileImage = async (userId) => {
  const citizen = await prisma.citizen.findUnique({
    where: { userId },
    select: { profileImageUrl: true },
  });

  if (!citizen) {
    throw ApiError.notFound(
      "Citizen profile not found",
      "CITIZEN_NOT_FOUND"
    );
  }

  if (!citizen.profileImageUrl) {
    throw ApiError.badRequest(
      "No profile picture exists",
      "PROFILE_IMAGE_NOT_FOUND"
    );
  }

  const updatedCitizen = await prisma.citizen.update({
    where: { userId },
    data: { profileImageUrl: null },
    select: {
      id: true,
      fullName: true,
      profileImageUrl: true,
      updatedAt: true,
    },
  });

  await deleteLocalProfileImage(citizen.profileImageUrl);

  return updatedCitizen;
};
