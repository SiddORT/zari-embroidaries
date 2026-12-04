CREATE TABLE "vendor_type_master" (
	"id" serial PRIMARY KEY NOT NULL,
	"type_name" varchar(150) NOT NULL,
	"type_code" varchar(30) NOT NULL,
	"description" text,
	"status" boolean DEFAULT true NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"created_by" integer,
	"updated_by" integer,
	"deleted_by" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp,
	"deleted_at" timestamp
);