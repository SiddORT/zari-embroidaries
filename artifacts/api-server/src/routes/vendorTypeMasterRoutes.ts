import { Router, type IRouter } from "express";

import { requireAuth } from "../middlewares/requireAuth";
import { checkPermission } from "../middlewares/checkPermission";

import * as controller from "../controllers/vendorTypeMasterController";

import { MASTERS_VENDOR_TYPES } from "../constants/permissions";

const router: IRouter = Router();

// CREATE
router.post(
  "/vendor-type-master",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.ADD_EDIT),
  controller.createVendorTypeMaster,
);

// GET ALL
router.get(
  "/vendor-type-master",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.VIEW),
  controller.getVendorTypeMasters,
);

// EXPORT
router.get(
  "/vendor-type-master/export",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.DOWNLOAD),
  controller.exportVendorTypeRecords,
);

// IMPORT 
router.post(
  "/vendor-type-master/import",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.ADD_EDIT),
  controller.importVendorTypeRecords,
);

// GET BY ID
router.get(
  "/vendor-type-master/:id",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.VIEW),
  controller.getVendorTypeMasterById,
);

// UPDATE
router.put(
  "/vendor-type-master/:id",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.ADD_EDIT),
  controller.updateVendorTypeMaster,
);

// UPDATE STATUS
router.patch(
  "/vendor-type-master/:id",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.ADD_EDIT),
  controller.updateVendorTypeMasterStatus,
);

// DELETE
router.delete(
  "/vendor-type-master/:id",
  requireAuth,
  checkPermission(MASTERS_VENDOR_TYPES.DELETE),
  controller.deleteVendorTypeMaster,
);

export default router;