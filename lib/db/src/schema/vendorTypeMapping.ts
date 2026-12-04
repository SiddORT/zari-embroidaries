
import { pgTable, serial, integer, boolean, timestamp, uniqueIndex, } from "drizzle-orm/pg-core";
import { vendorsTable } from "./vendors";
import { vendorTypeMasterTable } from "./vendorType";
import { relations } from "drizzle-orm";

export const vendorTypeMappingTable = pgTable( "vendor_type_mapping", {
    id: serial("id").primaryKey(),

    vendorId: integer("vendor_id")
      .notNull()
      .references(() => vendorsTable.id),

    vendorTypeId: integer("vendor_type_id")
      .notNull()
      .references(() => vendorTypeMasterTable.id),

    createdBy: integer("created_by").notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

    updatedBy: integer("updated_by"),

    updatedAt: timestamp("updated_at", {
      withTimezone: true,
    }),

    isDeleted: boolean("is_deleted")
      .notNull()
      .default(false),

    deletedBy: integer("deleted_by"),

    deletedAt: timestamp("deleted_at", {
      withTimezone: true,
    }),
  },
  (table) => [
    uniqueIndex("vendor_type_mapping_unique")
      .on(table.vendorId, table.vendorTypeId),
  ],
);

export const vendorTypeMappingRelations = relations(
  vendorTypeMappingTable,
  ({ one }) => ({
    vendor: one(vendorsTable, {
      fields: [vendorTypeMappingTable.vendorId],
      references: [vendorsTable.id],
    }),

    vendorType: one(vendorTypeMasterTable, {
      fields: [vendorTypeMappingTable.vendorTypeId],
      references: [vendorTypeMasterTable.id],
    }),
  })
);

export type VendorTypeMappingRecord = typeof vendorTypeMappingTable.$inferSelect;
export type InsertVendorTypeMapping = typeof vendorTypeMappingTable.$inferInsert;
