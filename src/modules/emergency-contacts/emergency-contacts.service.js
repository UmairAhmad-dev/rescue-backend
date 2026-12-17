
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";

const contactSelect = {
  id: true,
  name: true,
  phone: true,
  relationship: true,
  isPrimary: true,
  createdAt: true,
  updatedAt: true,
};

const getCitizenId = async (userId) => {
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

  return citizen.id;
};

// Get all emergency contacts belonging to the logged-in citizen.
export const getContacts = async (userId) => {
  const citizenId = await getCitizenId(userId);

  return prisma.emergencyContact.findMany({
    where: { citizenId },
    select: contactSelect,
    orderBy: [
      { isPrimary: "desc" },
      { createdAt: "desc" },
    ],
  });
};

// Add a new emergency contact.
export const createContact = async (userId, input) => {
  const citizenId = await getCitizenId(userId);
  const isPrimary = input.isPrimary === true;

  return prisma.$transaction(async (tx) => {
    // Only one contact can be primary.
    if (isPrimary) {
      await tx.emergencyContact.updateMany({
        where: { citizenId },
        data: { isPrimary: false },
      });
    }

    return tx.emergencyContact.create({
      data: {
        citizenId,
        name: input.name.trim(),
        phone: input.phone.trim(),
        relationship: input.relationship?.trim() || null,
        isPrimary,
      },
      select: contactSelect,
    });
  });
};

// Update an existing emergency contact.
export const updateContact = async (userId, contactId, input) => {
  const citizenId = await getCitizenId(userId);

  const existing = await prisma.emergencyContact.findFirst({
    where: {
      id: contactId,
      citizenId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw ApiError.notFound(
      "Emergency contact not found",
      "CONTACT_NOT_FOUND"
    );
  }

  const data = {};

  if (input.name !== undefined) {
    data.name = input.name.trim();
  }

  if (input.phone !== undefined) {
    data.phone = input.phone.trim();
  }

  if (input.relationship !== undefined) {
    data.relationship = input.relationship.trim() || null;
  }

  if (input.isPrimary !== undefined) {
    data.isPrimary = input.isPrimary;
  }

  if (Object.keys(data).length === 0) {
    throw ApiError.badRequest(
      "No contact fields were provided",
      "NO_CHANGES"
    );
  }

  return prisma.$transaction(async (tx) => {
    // Make this contact the only primary contact.
    if (data.isPrimary === true) {
      await tx.emergencyContact.updateMany({
        where: {
          citizenId,
          NOT: { id: contactId },
        },
        data: { isPrimary: false },
      });
    }

    return tx.emergencyContact.update({
      where: { id: contactId },
      data,
      select: contactSelect,
    });
  });
};

// Delete an emergency contact belonging to the logged-in citizen.
export const deleteContact = async (userId, contactId) => {
  const citizenId = await getCitizenId(userId);

  const existing = await prisma.emergencyContact.findFirst({
    where: {
      id: contactId,
      citizenId,
    },
    select: { id: true },
  });

  if (!existing) {
    throw ApiError.notFound(
      "Emergency contact not found",
      "CONTACT_NOT_FOUND"
    );
  }

  await prisma.emergencyContact.delete({
    where: { id: contactId },
  });

  return { id: contactId };
};
