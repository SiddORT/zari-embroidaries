import { pgTable, serial, varchar, text, boolean, integer, timestamp, } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { relations } from "drizzle-orm";
import { vendorTypeMappingTable } from "./vendorTypeMapping";


export const vendorTypeMasterTable = pgTable( "vendor_type_master", {
    id: serial("id").primaryKey(),

    typeName: varchar("type_name", { length: 150 }).notNull(),

    typeCode: varchar("type_code", { length: 30 }).notNull(),

    description: text("description"),

    status: boolean("status").notNull().default(true),

    isDeleted: boolean("is_deleted").notNull().default(false),

    createdBy: integer("created_by"),

    updatedBy: integer("updated_by"),

    deletedBy: integer("deleted_by"),

    createdAt: timestamp("created_at").defaultNow().notNull(),

    updatedAt: timestamp("updated_at"),

    deletedAt: timestamp("deleted_at"),
  }
);

export const vendorTypeMasterRelations = relations(
  vendorTypeMasterTable,
  ({ many }) => ({
    vendorMappings: many(vendorTypeMappingTable),
  })
);

// Insert validation schema
export const insertVendorTypeMasterSchema = createInsertSchema(
  vendorTypeMasterTable,
).omit({
  id: true,
  createdBy: true,
  updatedBy: true,
  deletedBy: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  isDeleted: true,
}).extend({
  typeName: z.string().trim().min(2).max(150),
  typeCode: z.string().trim().min(2).max(30),
  description: z.string().nullable().optional(),
});

// Update validation schema
export const updateVendorTypeMasterSchema = insertVendorTypeMasterSchema.partial();

// Status validation schema
export const updateVendorTypeStatusSchema = z.object({
  status: z.boolean(),
});

// Query validation schema
export const vendorTypeMasterQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().optional(),
  status: z.enum(["active", "inactive", "all"]).optional().default("all"),
  paginate: z.enum(["true", "false"]).optional().default("true"),
});

export type InsertVendorTypeMaster = z.infer< typeof insertVendorTypeMasterSchema >;
export type UpdateVendorTypeMaster = z.infer< typeof updateVendorTypeMasterSchema >;