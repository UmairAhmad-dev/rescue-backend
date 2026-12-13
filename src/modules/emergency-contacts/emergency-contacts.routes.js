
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

router.use(authorize("CITIZEN"));

router.get("/", listContacts);

router.post(
  "/",
  validate(createContactRules),
  addContact
);

router.put(
  "/:id",
  validate(updateContactRules),
  editContact
);

router.delete(
  "/:id",
  validate(contactIdRules),
  removeContact
);

export default router;
