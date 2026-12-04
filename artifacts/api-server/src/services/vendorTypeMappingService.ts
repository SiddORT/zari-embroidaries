
import {
  db,
  vendorTypeMappingTable,
  vendorTypeMasterTable,
  and,
  eq,
  inArray,
} from "@workspace/db";

// --------------------------------------------------
// Attach Vendor Type IDs to Vendors
// --------------------------------------------------

export async function attachVendorTypeIds<T extends { id: number }>(
  rows: T[]
): Promise<(T & { vendorTypeIds: number[] })[]> {
  if (rows.length === 0) return [];

  const vendorIds = rows.map((vendor) => vendor.id);

  const mappings = await db
    .select({
      vendorId: vendorTypeMappingTable.vendorId,
      vendorTypeId: vendorTypeMappingTable.vendorTypeId,
    })
    .from(vendorTypeMappingTable)
    .where(
      and(
        inArray(vendorTypeMappingTable.vendorId, vendorIds),
        eq(vendorTypeMappingTable.isDeleted, false)
      )
    );

  const mappingMap = new Map<number, number[]>();

  for (const mapping of mappings) {
    const existing = mappingMap.get(mapping.vendorId) ?? [];

    existing.push(mapping.vendorTypeId);

    mappingMap.set(mapping.vendorId, existing);
  }

  return rows.map((vendor) => ({
    ...vendor,
    vendorTypeIds: mappingMap.get(vendor.id) ?? [],
  }));
}

// --------------------------------------------------
// Validate Vendor Type IDs
// --------------------------------------------------

export async function validateVendorTypeIds(
  ids: number[] | undefined
): Promise<boolean> {
  if (!ids || ids.length === 0) return true;

  const uniqueIds = [...new Set(ids)];

  if (uniqueIds.length !== ids.length) return false;

  const validTypes = await db
    .select({
      id: vendorTypeMasterTable.id,
    })
    .from(vendorTypeMasterTable)
    .where(
      and(
        inArray(vendorTypeMasterTable.id, uniqueIds),
        eq(vendorTypeMasterTable.status, true),
        eq(vendorTypeMasterTable.isDeleted, false)
      )
    );

  return validTypes.length === uniqueIds.length;
}

// --------------------------------------------------
// Synchronize Vendor Type Mappings
// --------------------------------------------------

export async function syncVendorTypeMappings(
  tx: any,
  vendorId: number,
  vendorTypeIds: number[],
  userId: number
): Promise<void> {
  const uniqueIds = [...new Set(vendorTypeIds)];

  const existingMappings = await tx
    .select()
    .from(vendorTypeMappingTable)
    .where(eq(vendorTypeMappingTable.vendorId, vendorId));

  const existingMap = new Map(
    existingMappings.map((mapping: any) => [
      mapping.vendorTypeId,
      mapping,
    ])
  );

  const now = new Date();

  // Add or reactivate selected vendor types.
  for (const typeId of uniqueIds) {
    const existing = existingMap.get(typeId) as
      | (typeof existingMappings)[number]
      | undefined;

    if (existing) {
      if (existing.isDeleted) {
        await tx
          .update(vendorTypeMappingTable)
          .set({
            isDeleted: false,
            deletedBy: null,
            deletedAt: null,
            updatedBy: userId,
            updatedAt: now,
          })
          .where(eq(vendorTypeMappingTable.id, existing.id));
      }
    } else {
      await tx.insert(vendorTypeMappingTable).values({
        vendorId,
        vendorTypeId: typeId,
        createdBy: userId,
      });
    }
  }

  // Soft-delete mappings that are no longer selected.
  for (const existing of existingMappings) {
    if (
      !existing.isDeleted &&
      !uniqueIds.includes(existing.vendorTypeId)
    ) {
      await tx
        .update(vendorTypeMappingTable)
        .set({
          isDeleted: true,
          deletedBy: userId,
          deletedAt: now,
          updatedBy: userId,
          updatedAt: now,
        })
        .where(eq(vendorTypeMappingTable.id, existing.id));
    }
  }
}
