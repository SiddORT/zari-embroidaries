CREATE TABLE "vendor_type_mapping" (
	"id" serial PRIMARY KEY NOT NULL,
	"vendor_id" integer NOT NULL,
	"vendor_type_id" integer NOT NULL,
	"created_by" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" integer,
	"updated_at" timestamp with time zone,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_by" integer,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "vendor_type_mapping" ADD CONSTRAINT "vendor_type_mapping_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vendor_type_mapping" ADD CONSTRAINT "vendor_type_mapping_vendor_type_id_vendor_type_master_id_fk" FOREIGN KEY ("vendor_type_id") REFERENCES "public"."vendor_type_master"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vendor_type_mapping_unique" ON "vendor_type_mapping" USING btree ("vendor_id","vendor_type_id");