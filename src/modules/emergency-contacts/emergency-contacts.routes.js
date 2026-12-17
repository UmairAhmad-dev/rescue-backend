
import express from "express";

import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";

import {
  listContacts,
  addContact,
  editContact,
  removeContact,
} from "./emergency-contacts.controller.js";

import {
  contactIdRules,
  createContactRules,
  updateContactRules,
} from "./emergency-contacts.validators.js";

const router = express.Router();

// Only authenticated citizens can manage their contacts.
router.use(authorize("CITIZEN"));

// Get all emergency contacts.
router.get(
  "/",
  listContacts
);

// Add a new emergency contact.
router.post(
  "/",
  validate(createContactRules),
  addContact
);

// Update an existing emergency contact.
router.put(
  "/:id",
  validate(updateContactRules),
  editContact
);

// Delete an emergency contact.
router.delete(
  "/:id",
  validate(contactIdRules),
  removeContact
);

export default router;
