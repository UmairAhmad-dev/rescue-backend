
import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  getContacts,
  createContact,
  updateContact,
  deleteContact,
} from "./emergency-contacts.service.js";

// Get citizen's emergency contacts.
export const listContacts = asyncHandler(async (req, res) => {
  const contacts = await getContacts(req.user.id);

  sendSuccess(res, {
    message: "Emergency contacts retrieved successfully",
    data: contacts,
  });
});

// Add a new emergency contact.
export const addContact = asyncHandler(async (req, res) => {
  const contact = await createContact(req.user.id, req.body);

  sendSuccess(res, {
    statusCode: 201,
    message: "Emergency contact added successfully",
    data: contact,
  });
});

// Update an emergency contact.
export const editContact = asyncHandler(async (req, res) => {
  const contact = await updateContact(
    req.user.id,
    req.params.id,
    req.body
  );

  sendSuccess(res, {
    message: "Emergency contact updated successfully",
    data: contact,
  });
});

// Delete an emergency contact.
export const removeContact = asyncHandler(async (req, res) => {
  const result = await deleteContact(
    req.user.id,
    req.params.id
  );

  sendSuccess(res, {
    message: "Emergency contact deleted successfully",
    data: result,
  });
});
