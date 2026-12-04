import { Router, type IRouter } from "express";
// import { eq, ilike, or, and, desc, count, asc } from "drizzle-orm";
import { db, vendorsTable, vendorTypeMappingTable, eq, ilike, or, and, desc, count } from "@workspace/db";
import { insertVendorSchema, updateVendorSchema } from "@workspace/db";
import { requireAuth } from "../middlewares/requireAuth";
import { checkPermission } from "../middlewares/checkPermission";
import { ACCOUNTS_CREDIT_DEBIT_NOTES, MASTERS_VENDORS, STOCK_PURCHASE_ORDERS, STOCK_PURCHASE_RECEIPTS } from "../constants/permissions";
import { logger } from "../lib/logger";
import { zodFieldErrorsToHuman } from "../lib/importHelpers";
import { persistAttachmentArray } from "../utils/uploadHelper";
import { validateVendorTypeIds, syncVendorTypeMappings, } from "../services/vendorTypeMappingService";
import type { Request } from "express";

const router: IRouter = Router();
type AuthRequest = Request & { user?: { userId: number; email: string; role: string } };

function buildWhere(search: string, status: string) {
  const conditions = [eq(vendorsTable.isDeleted, false)];
  if (status === "active") conditions.push(eq(vendorsTable.isActive, true));
  else if (status === "inactive") conditions.push(eq(vendorsTable.isActive, false));
  if (search) {
    conditions.push(or(
      ilike(vendorsTable.vendorCode, `%${search}%`),
      ilike(vendorsTable.brandName, `%${search}%`),
      ilike(vendorsTable.contactName, `%${search}%`),
      ilike(vendorsTable.contactNo, `%${search}%`),
    )!);
  }
  return and(...conditions);
}

router.get( "/vendors", requireAuth, checkPermission({ any: [ MASTERS_VENDORS.VIEW, STOCK_PURCHASE_ORDERS.VIEW, ACCOUNTS_CREDIT_DEBIT_NOTES.VIEW, ], }),
  async (req: AuthRequest, res): Promise<void> => {
    const search = (req.query.search as string) ?? "";
    const status = (req.query.status as string) ?? "all";
    const page = Math.max( 1, parseInt((req.query.page as string) ?? "1", 10) );
    const limit = Math.min( 100, Math.max(1, parseInt((req.query.limit as string) ?? "10", 10)) );
    const offset = (page - 1) * limit;

    const whereClause = buildWhere(search, status);

    const [rows, countRows] = await Promise.all([
      db.query.vendorsTable.findMany({
        where: whereClause,
        orderBy: [
          desc(vendorsTable.createdAt),
          desc(vendorsTable.id),
        ],
        limit,
        offset,
        with: {
          vendorTypeMappings: {
            columns: {
              vendorTypeId: true,
              typeCode: true,
              typeName:true
            },
            where: eq(vendorTypeMappingTable.isDeleted, false),
          },
        },
      }),

      db
        .select({ id: vendorsTable.id })
        .from(vendorsTable)
        .where(whereClause),
    ]);

    const data = rows.map(({ vendorTypeMappings, ...vendor }) => ({
      ...vendor,
      vendorTypeIds: vendorTypeMappings.map(
        (mapping) => mapping.vendorTypeId
      ),
    }));

    res.json({
      data,
      total: countRows.length,
      page,
      limit,
    });
  }
);

router.get("/vendors/export-all", requireAuth, checkPermission(MASTERS_VENDORS.DOWNLOAD), async (req: AuthRequest, res): Promise<void> => {
  const search = (req.query.search as string) ?? "";
  const status = (req.query.status as string) ?? "all";
  const whereClause = buildWhere(search, status);
  const rows = await db.select().from(vendorsTable).where(whereClause).orderBy(desc(vendorsTable.createdAt), desc(vendorsTable.id));
  res.json({ data: rows });
});

router.get("/vendors/all", requireAuth, async (_req, res): Promise<void> => {
  const rows = await db.select().from(vendorsTable)
    .where(and(eq(vendorsTable.isDeleted, false), eq(vendorsTable.isActive, true)))
    .orderBy(vendorsTable.brandName);
  res.json(rows);
});

router.get( "/vendors/:id", requireAuth, checkPermission(MASTERS_VENDORS.VIEW),
  async (req, res): Promise<void> => {
    const id = parseInt(String(req.params.id), 10);

    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid ID" });
      return;
    }

    const record = await db.query.vendorsTable.findFirst({
      where: (vendor, { eq, and }) =>
        and(
          eq(vendor.id, id),
          eq(vendor.isDeleted, false)
        ),

      with: {
        vendorTypeMappings: {
          where: (mapping, { eq }) =>
            eq(mapping.isDeleted, false),

          with: {
            vendorType: true,
          },
        },
      },
    });

    if (!record) {
      res.status(404).json({ error: "Vendor not found" });
      return;
    }

    res.json({
      ...record,
      vendorTypeIds: record.vendorTypeMappings.map(
        (mapping) => mapping.vendorTypeId
      ),
      vendorTypes: record.vendorTypeMappings
        .map((mapping) => mapping.vendorType)
        .filter(Boolean),
    });
  }
);

router.post( "/vendors", requireAuth, checkPermission(MASTERS_VENDORS.ADD_EDIT),
  async (req: AuthRequest, res): Promise<void> => {
    // 1. Validate request payload
    const parsed = insertVendorSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten(),
      });
      return;
    }

    const {
      paymentAttachments: rawAtt,
      vendorTypeIds = [],
      ...vendorData
    } = parsed.data;

    // 2. Validate vendor types
    const isValidVendorTypes = await validateVendorTypeIds(vendorTypeIds);

    if (!isValidVendorTypes) {
      res.status(400).json({
        error: "One or more selected vendor types are invalid or inactive.",
      });
      return;
    }

    // 3. Check duplicate vendor
    const existing = await db
      .select({ id: vendorsTable.id })
      .from(vendorsTable)
      .where(
        and(
          eq(vendorsTable.brandName, vendorData.brandName),
          eq(vendorsTable.isDeleted, false)
        )
      );

    if (existing.length > 0) {
      res.status(409).json({
        error: "A vendor with this Brand / Vendor Name already exists.",
      });
      return;
    }

    const userId = req.user?.userId;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const createdBy = req.user?.email ?? "system";

    // 4. Persist attachments
    const paymentAttachments =
      rawAtt !== undefined
        ? await persistAttachmentArray(rawAtt, {
            entity: "vendors",
            category: "payments",
          })
        : undefined;

    // 5. Create vendor and mappings in one transaction
    const record = await db.transaction(async (tx) => {
      const [{ total }] = await tx
        .select({ total: count() })
        .from(vendorsTable);

      const vendorCode = `VEN${String(total + 1).padStart(4, "0")}`;

      const [newVendor] = await tx
        .insert(vendorsTable)
        .values({
          ...vendorData,
          ...(paymentAttachments !== undefined
            ? { paymentAttachments }
            : {}),
          vendorCode,
          createdBy,
        })
        .returning();

      // Insert vendor-type mappings
      if (vendorTypeIds.length > 0) {
        await syncVendorTypeMappings(
          tx,
          newVendor.id,
          vendorTypeIds,
          userId
        );
      }

      return newVendor;
    });

    logger.info(
      {
        id: record.id,
        vendorCode: record.vendorCode,
        vendorTypeIds,
      },
      "Vendor created"
    );

    res.status(201).json({
      ...record,
      vendorTypeIds,
    });
  }
);

router.post("/vendors/import", requireAuth, checkPermission(MASTERS_VENDORS.ADD_EDIT), async (req: AuthRequest, res): Promise<void> => {
  const body = req.body;
  if (!Array.isArray(body) || body.length === 0) {
    res.status(400).json({ error: "Request body must be a non-empty array." });
    return;
  }

  const createdBy = req.user?.email ?? "system";
  let imported = 0;
  let skipped = 0;
  const errors: { row: number; name: string; error: string }[] = [];

  for (let i = 0; i < body.length; i++) {
    const row = body[i] as Record<string, unknown>;
    const rowNum = i + 2;
    const brandName = String(row.brandName ?? "").trim();

    const hasGst = row.hasGst === true || row.hasGst === "true" || row.hasGst === "Yes";
    const parsed = insertVendorSchema.safeParse({
      brandName,
      contactName: String(row.contactName ?? "").trim(),
      email: String(row.email ?? "").trim() || undefined,
      altEmail: String(row.altEmail ?? "").trim() || undefined,
      contactNo: String(row.contactNo ?? "").trim() || undefined,
      altContactNo: String(row.altContactNo ?? "").trim() || undefined,
      country: String(row.country ?? "").trim() || undefined,
      hasGst,
      gstNo: hasGst ? (String(row.gstNo ?? "").trim() || undefined) : undefined,
      addresses: Array.isArray(row.addresses) && row.addresses.length > 0 ? row.addresses : undefined,
      bankAccounts: Array.isArray(row.bankAccounts) && row.bankAccounts.length > 0 ? row.bankAccounts : undefined,
      isActive: true,
    });

    if (!parsed.success) {
      const msgs = zodFieldErrorsToHuman(parsed.error.flatten().fieldErrors);
      errors.push({ row: rowNum, name: brandName, error: msgs });
      continue;
    }

    const dup = await db.select({ id: vendorsTable.id }).from(vendorsTable)
      .where(and(eq(vendorsTable.brandName, parsed.data.brandName), eq(vendorsTable.isDeleted, false)));
    if (dup.length > 0) { skipped++; continue; }

    try {
      const [{ total }] = await db.select({ total: count() }).from(vendorsTable);
      const vendorCode = `VEN${String(total + 1).padStart(4, "0")}`;
      await db.insert(vendorsTable).values({ ...parsed.data, paymentAttachments: undefined, vendorCode, createdBy });
      imported++;
    } catch {
      errors.push({ row: rowNum, name: brandName, error: "Database insert failed." });
    }
  }

  logger.info({ imported, skipped, errors: errors.length }, "Vendor bulk import");
  res.json({ imported, skipped, errors });
});


router.put(
  "/vendors/:id",
  requireAuth,
  checkPermission(MASTERS_VENDORS.ADD_EDIT),
  async (req: AuthRequest, res): Promise<void> => {
    // 1. Validate vendor ID
    const id = parseInt(String(req.params.id), 10);

    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid ID" });
      return;
    }

    // 2. Validate payload
    const parsed = updateVendorSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        error: "Validation failed",
        details: parsed.error.flatten(),
      });
      return;
    }

    const {
      paymentAttachments: rawAtt,
      vendorTypeIds,
      ...vendorData
    } = parsed.data;

    // 3. Check whether vendor exists
    const [existingVendor] = await db
      .select({ id: vendorsTable.id })
      .from(vendorsTable)
      .where(
        and(
          eq(vendorsTable.id, id),
          eq(vendorsTable.isDeleted, false)
        )
      );

    if (!existingVendor) {
      res.status(404).json({ error: "Vendor not found" });
      return;
    }

    // 4. Check duplicate vendor name
    if (vendorData.brandName) {
      const conflict = await db
        .select({ id: vendorsTable.id })
        .from(vendorsTable)
        .where(
          and(
            eq(vendorsTable.brandName, vendorData.brandName),
            eq(vendorsTable.isDeleted, false)
          )
        );

      if (conflict.some((vendor) => vendor.id !== id)) {
        res.status(409).json({
          error: "A vendor with this Brand / Vendor Name already exists.",
        });
        return;
      }
    }

    const userId = req.user?.userId;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    // 5. Validate vendor types only when provided
    if (vendorTypeIds !== undefined) {
      const isValidVendorTypes =
        await validateVendorTypeIds(vendorTypeIds);

      if (!isValidVendorTypes) {
        res.status(400).json({
          error: "One or more selected vendor types are invalid or inactive.",
        });
        return;
      }
    }

    const updatedBy = req.user?.email ?? "system";

    // 6. Persist attachments
    const paymentAttachments =
      rawAtt !== undefined
        ? await persistAttachmentArray(rawAtt, {
            entity: "vendors",
            category: "payments",
          })
        : undefined;

    // 7. Update vendor and mappings in transaction
    const record = await db.transaction(async (tx) => {
      const [updatedVendor] = await tx
        .update(vendorsTable)
        .set({
          ...vendorData,
          ...(paymentAttachments !== undefined
            ? { paymentAttachments }
            : {}),
          updatedBy,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(vendorsTable.id, id),
            eq(vendorsTable.isDeleted, false)
          )
        )
        .returning();

      if (!updatedVendor) {
        throw new Error("Vendor not found");
      }

      // Synchronize mappings only when vendorTypeIds is provided.
      if (vendorTypeIds !== undefined) {
        await syncVendorTypeMappings(
          tx,
          id,
          vendorTypeIds,
          userId
        );
      }

      return updatedVendor;
    });

    logger.info(
      {
        id: record.id,
        vendorTypeIds,
      },
      "Vendor updated"
    );

    // 8. Return updated vendor
    res.json({
      ...record,
      ...(vendorTypeIds !== undefined ? { vendorTypeIds } : {}),
    });
  }
);


router.patch("/vendors/:id/status", requireAuth, checkPermission(MASTERS_VENDORS.ADD_EDIT), async (req: AuthRequest, res): Promise<void> => {
  const id = parseInt(String(req.params.id), 10);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  const [existing] = await db.select().from(vendorsTable).where(and(eq(vendorsTable.id, id), eq(vendorsTable.isDeleted, false)));
  if (!existing) { res.status(404).json({ error: "Vendor not found" }); return; }
  const updatedBy = req.user?.email ?? "system";
  const [record] = await db.update(vendorsTable)
    .set({ isActive: !existing.isActive, updatedBy, updatedAt: new Date() })
    .where(eq(vendorsTable.id, id)).returning();
  res.json(record);
});


router.delete(
  "/vendors/:id",
  requireAuth,
  checkPermission(MASTERS_VENDORS.DELETE),
  async (req: AuthRequest, res): Promise<void> => {
    // 1. Validate vendor ID
    const id = parseInt(String(req.params.id), 10);

    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid ID" });
      return;
    }

    const userId = req.user?.userId;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const updatedBy = req.user?.email ?? "system";
    const now = new Date();

    // 2. Soft-delete vendor and its mappings
    const deletedVendor = await db.transaction(async (tx) => {
      const [record] = await tx
        .update(vendorsTable)
        .set({
          isDeleted: true,
          updatedBy,
          updatedAt: now,
          deletedBy: updatedBy,
          deletedAt: now,
        })
        .where(
          and(
            eq(vendorsTable.id, id),
            eq(vendorsTable.isDeleted, false)
          )
        )
        .returning();

      if (!record) {
        return null;
      }

      // Soft-delete active vendor-type mappings
      await tx
        .update(vendorTypeMappingTable)
        .set({
          isDeleted: true,
          deletedBy: userId,
          deletedAt: now,
          updatedBy: userId,
          updatedAt: now,
        })
        .where(
          and(
            eq(vendorTypeMappingTable.vendorId, id),
            eq(vendorTypeMappingTable.isDeleted, false)
          )
        );

      return record;
    });

    if (!deletedVendor) {
      res.status(404).json({ error: "Vendor not found" });
      return;
    }

    logger.info(
      { id, vendorCode: deletedVendor.vendorCode },
      "Vendor deleted"
    );

    res.json({
      message: "Vendor deleted successfully",
    });
  }
);


export default router;
