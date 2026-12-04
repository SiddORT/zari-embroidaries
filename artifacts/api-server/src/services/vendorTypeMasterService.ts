import { db, and, asc, count, desc, eq, ilike, or, } from "@workspace/db";
import {
  vendorTypeMasterTable,
  insertVendorTypeMasterSchema,
  type InsertVendorTypeMaster,
  type UpdateVendorTypeMaster,
} from "@workspace/db";
import { logger } from "../lib/logger";
import { checkDuplicate } from "../utils/checkDuplicate";
import { getErrorMessage } from "../utils/getErrorMessage";

// Helper to build WHERE conditions
export const buildVendorTypeWhere = (
  search: string,
  status: string,
) => {
  const conditions = [];

  // Exclude deleted records
  conditions.push(
    eq(vendorTypeMasterTable.isDeleted, false),
  );

  if (search) {
    conditions.push(
      or(
        ilike(vendorTypeMasterTable.typeName, `%${search}%`),
        ilike(vendorTypeMasterTable.typeCode, `%${search}%`),
        ilike(vendorTypeMasterTable.description, `%${search}%`),
      ),
    );
  }

  if (status === "active") {
    conditions.push(
      eq(vendorTypeMasterTable.status, true),
    );
  } else if (status === "inactive") {
    conditions.push(
      eq(vendorTypeMasterTable.status, false),
    );
  }

  return and(...conditions);
};

// CREATE
export async function createVendorTypeMaster(
  data: InsertVendorTypeMaster,
  userId: number,
) {
  const exists = await checkDuplicate({
    table: vendorTypeMasterTable,
    column: vendorTypeMasterTable.typeCode,
    value: data.typeCode,
    deletedColumn: vendorTypeMasterTable.isDeleted,
  });

  if (exists) {
    throw new Error("Vendor type code already exists");
  }

  const [vendorType] = await db
    .insert(vendorTypeMasterTable)
    .values({
      ...data,
      createdBy: userId,
    })
    .returning();

  return vendorType;
}

// GET ALL WITH PAGINATION / DROPDOWN
export async function getVendorTypeMasters(params: {
  page: number;
  limit: number;
  search?: string;
  status?: string;
  paginate: boolean;
}) {
  const {
    page,
    limit,
    search = "",
    status = "all",
    paginate,
  } = params;

  const whereClause = buildVendorTypeWhere(
    search,
    status,
  );

  // Dropdown data
  if (!paginate) {
    return db
      .select()
      .from(vendorTypeMasterTable)
      .where(whereClause)
      .orderBy(asc(vendorTypeMasterTable.typeName));
  }

  const offset = (page - 1) * limit;

  const data = await db
    .select()
    .from(vendorTypeMasterTable)
    .where(whereClause)
    .orderBy(desc(vendorTypeMasterTable.createdAt))
    .limit(limit)
    .offset(offset);

  const [{ total }] = await db
    .select({
      total: count(),
    })
    .from(vendorTypeMasterTable)
    .where(whereClause);

  const totalRecords = Number(total);

  return {
    data,
    page,
    limit,
    totalRecords,
    totalPages: Math.ceil(totalRecords / limit),
  };
}

// GET BY ID
export async function getVendorTypeMasterById(
  id: number,
) {
  const [vendorType] = await db
    .select()
    .from(vendorTypeMasterTable)
    .where(
      and(
        eq(vendorTypeMasterTable.id, id),
        eq(vendorTypeMasterTable.isDeleted, false),
      ),
    )
    .limit(1);

  return vendorType ?? null;
}

// UPDATE
export async function updateVendorTypeMaster(
  id: number,
  data: UpdateVendorTypeMaster,
  userId: number,
) {
  const exists = await checkDuplicate({
    table: vendorTypeMasterTable,
    column: vendorTypeMasterTable.typeCode,
    value: data.typeCode,
    id: id,
    deletedColumn: vendorTypeMasterTable.isDeleted,
  });

  if (exists) {
    throw new Error("Vendor type code already exists");
  }
  const [vendorType] = await db
    .update(vendorTypeMasterTable)
    .set({
      ...data,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(vendorTypeMasterTable.id, id),
        eq(vendorTypeMasterTable.isDeleted, false),
      ),
    )
    .returning();

  return vendorType ?? null;
}

// UPDATE STATUS
export async function updateVendorTypeMasterStatus(
  id: number,
  status: boolean,
  userId: number,
) {
  const [vendorType] = await db
    .update(vendorTypeMasterTable)
    .set({
      status,
      updatedBy: userId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(vendorTypeMasterTable.id, id),
        eq(vendorTypeMasterTable.isDeleted, false),
      ),
    )
    .returning();

  return vendorType ?? null;
}

// SOFT DELETE
export async function deleteVendorTypeMaster(
  id: number,
  userId: number,
) {
  const [vendorType] = await db
    .update(vendorTypeMasterTable)
    .set({
      isDeleted: true,
      deletedBy: userId,
      deletedAt: new Date(),
    })
    .where(
      and(
        eq(vendorTypeMasterTable.id, id),
        eq(vendorTypeMasterTable.isDeleted, false),
      ),
    )
    .returning();

  return vendorType ?? null;
}

// EXPORT / FETCH ALL RECORDS
export async function getAllVendorTypeRecords(
  search: string,
  status: string,
) {
  const whereClause = buildVendorTypeWhere(
    search,
    status,
  );

  return db
    .select()
    .from(vendorTypeMasterTable)
    .where(whereClause)
    .orderBy(desc(vendorTypeMasterTable.createdAt));
}

// BULK IMPORT
export async function bulkImportVendorTypeRecords(
  records: Array<{
    typeName: string;
    typeCode: string;
    description?: string | null;
    status?: boolean;
  }>,
  createdBy: number,
): Promise<{
  imported: number;
  skipped: number;
  errors: {
    row: number;
    typeCode: string;
    error: string;
  }[];
}> {
  let imported = 0;
  let skipped = 0;

  const errors: {
    row: number;
    typeCode: string;
    error: string;
  }[] = [];

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const rowNum = i + 2;

    const parsed = insertVendorTypeMasterSchema.safeParse({
      typeName: row.typeName?.toString().trim(),
      typeCode: row.typeCode?.toString().trim().toUpperCase(),
      description: row.description?.toString().trim() || null,
      status: row.status ?? true,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten();

      const errorParts = Object.entries(
        flattened.fieldErrors,
      ).map(([key, value]) => {
        return `${key}: ${value?.join(", ")}`;
      });

      errors.push({
        row: rowNum,
        typeCode: row.typeCode?.toString() || "",
        error: errorParts.join("; ") || "Invalid fields",
      });

      continue;
    }

    try {
      const [existing] = await db
        .select({
          id: vendorTypeMasterTable.id,
        })
        .from(vendorTypeMasterTable)
        .where(
          and(
            eq(vendorTypeMasterTable.isDeleted, false),
            or(
              eq(
                vendorTypeMasterTable.typeCode,
                parsed.data.typeCode,
              ),
              ilike(
                vendorTypeMasterTable.typeName,
                parsed.data.typeName,
              ),
            ),
          ),
        )
        .limit(1);

      if (existing) {
        skipped++;
        errors.push({
          row: rowNum,
          typeCode: parsed.data.typeCode,
          error: "Duplicate vendor type was skipped.",
        });
        continue;
      }

      await db.insert(vendorTypeMasterTable).values({
        ...parsed.data,
        createdBy,
      });

      imported++;
    } catch (error) {
      logger.error(
        error,
        `Failed to import vendor type at row ${rowNum}`,
      );

      errors.push({
        row: rowNum,
        typeCode: parsed.data.typeCode,
        error: getErrorMessage(
          error,
          "Database insert failed.",
        ),
      });
    }
  }

  return {
    imported,
    skipped,
    errors,
  };
}