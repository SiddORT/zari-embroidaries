import type { Request, Response } from "express";

import {
  insertVendorTypeMasterSchema,
  updateVendorTypeMasterSchema,
  updateVendorTypeStatusSchema,
  vendorTypeMasterQuerySchema,
} from "@workspace/db";
import { logger } from "../lib/logger";
import { getErrorMessage } from "../utils/getErrorMessage";
import * as vendorTypeService from "../services/vendorTypeMasterService";

type AuthRequest = Request & {
  user?: {
    userId: number;
    email: string;
    role: string;
  };
};

// CREATE
export async function createVendorTypeMaster(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const parsed = insertVendorTypeMasterSchema.safeParse(
    req.body,
  );

  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.flatten(),
    });
    return;
  }

  try {
    if (!req.user) {
      res.status(401).json({
        error: "Unauthorized",
      });
      return;
    }

    const vendorType =
      await vendorTypeService.createVendorTypeMaster(
        parsed.data,
        req.user.userId,
      );

    res.status(201).json({
      data: vendorType,
      message: "Vendor type created successfully",
    });
  }catch (error) {
    logger.error(error, "Create vendor type failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Failed to create vendor type",
      ),
    });
  }
}

// GET ALL
export async function getVendorTypeMasters(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const parsed = vendorTypeMasterQuerySchema.safeParse(
    req.query,
  );

  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.flatten(),
    });
    return;
  }

  try {
    const result =
      await vendorTypeService.getVendorTypeMasters({
        page: parsed.data.page,
        limit: parsed.data.limit,
        search: parsed.data.search,
        status: parsed.data.status,
        paginate: parsed.data.paginate === "true",
      });

    res.json(result);
  } catch (error) {
    logger.error(error, "Fetch vendor types failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Failed to fetch vendor types",
      ),
    });
  }
}

// GET BY ID
export async function getVendorTypeMasterById(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({
      error: "Invalid vendor type ID",
    });
    return;
  }

  try {
    const vendorType =
      await vendorTypeService.getVendorTypeMasterById(id);

    if (!vendorType) {
      res.status(404).json({
        error: "Vendor type not found",
      });
      return;
    }

    res.json({
      data: vendorType,
    });
  } catch (error) {
    logger.error(error, "Fetch vendor type failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Failed to fetch vendor type",
      ),
    });
  }
}

// UPDATE
export async function updateVendorTypeMaster(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({
      error: "Invalid vendor type ID",
    });
    return;
  }

  const parsed = updateVendorTypeMasterSchema.safeParse(
    req.body,
  );

  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.flatten(),
    });
    return;
  }

  try {
    if (!req.user) {
      res.status(401).json({
        error: "Unauthorized",
      });
      return;
    }

    const vendorType =
      await vendorTypeService.updateVendorTypeMaster(
        id,
        parsed.data,
        req.user.userId,
      );

    if (!vendorType) {
      res.status(404).json({
        error: "Vendor type not found",
      });
      return;
    }

    res.json({
      data: vendorType,
      message: "Vendor type updated successfully",
    });
  } catch (error) {
    logger.error(error, "Update vendor type failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Failed to update vendor type",
      ),
    });
  }
}

// UPDATE STATUS
export async function updateVendorTypeMasterStatus(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({
      error: "Invalid vendor type ID",
    });
    return;
  }

  const parsed = updateVendorTypeStatusSchema.safeParse(
    req.body,
  );

  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.flatten(),
    });
    return;
  }

  try {
    if (!req.user) {
      res.status(401).json({
        error: "Unauthorized",
      });
      return;
    }

    const vendorType =
      await vendorTypeService.updateVendorTypeMasterStatus(
        id,
        parsed.data.status,
        req.user.userId,
      );

    if (!vendorType) {
      res.status(404).json({
        error: "Vendor type not found",
      });
      return;
    }

    res.json({
      data: vendorType,
      message: "Vendor type status updated successfully",
    });
  } catch (error) {
    logger.error(error, "Update vendor type status failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Failed to update vendor type status",
      ),
    });
  }
}

// DELETE
export async function deleteVendorTypeMaster(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({
      error: "Invalid vendor type ID",
    });
    return;
  }

  try {
    if (!req.user) {
      res.status(401).json({
        error: "Unauthorized",
      });
      return;
    }

    const vendorType =
      await vendorTypeService.deleteVendorTypeMaster(
        id,
        req.user.userId,
      );

    if (!vendorType) {
      res.status(404).json({
        error: "Vendor type not found",
      });
      return;
    }

    res.json({
      data: vendorType,
      message: "Vendor type deleted successfully",
    });
  } catch (error) {
    logger.error(error, "Delete vendor type failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Failed to delete vendor type",
      ),
    });
  }
}

// EXPORT
export async function exportVendorTypeRecords(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  try {
    const search = (req.query.search as string) ?? "";
    const status = (req.query.status as string) ?? "all";

    const records =
      await vendorTypeService.getAllVendorTypeRecords(
        search,
        status,
      );

    res.json({
      message: "Vendor types fetched successfully",
      data: records,
    });
  } catch (error) {
    logger.error(error, "Vendor type export failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Failed to export vendor types",
      ),
    });
  }
}

// IMPORT
export async function importVendorTypeRecords(
  req: AuthRequest,
  res: Response,
): Promise<void> {
  const body = req.body;

  if (!Array.isArray(body) || body.length === 0) {
    res.status(400).json({
      error: "Request body must be a non-empty array of vendor types.",
    });
    return;
  }

  if (!req.user) {
    res.status(401).json({
      error: "Unauthorized",
    });
    return;
  }

  try {
    const result =
      await vendorTypeService.bulkImportVendorTypeRecords(
        body,
        req.user.userId,
      );

    logger.info(
      {
        imported: result.imported,
        skipped: result.skipped,
        errors: result.errors.length,
      },
      "Vendor type bulk import completed",
    );

    res.json({
      imported: result.imported,
      skipped: result.skipped,
      errors: result.errors,
    });
  } catch (error) {
    logger.error(error, "Vendor type bulk import failed");

    res.status(500).json({
      error: getErrorMessage(
        error,
        "Vendor type import failed",
      ),
    });
  }
}