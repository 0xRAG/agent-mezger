CREATE TABLE "appraisals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request" jsonb NOT NULL,
	"request_fingerprint" text NOT NULL,
	"intent" text NOT NULL,
	"payer_address" text,
	"payment_id" uuid,
	"result" jsonb NOT NULL,
	"comps_used" uuid[],
	"llm_model" text NOT NULL,
	"llm_input_tokens" integer NOT NULL,
	"llm_output_tokens" integer NOT NULL,
	"duration_ms" integer NOT NULL,
	"spec_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "option_catalog" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category" text,
	"desirability_signal" numeric
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_listing_id" text,
	"source_url" text NOT NULL,
	"sold_at" date,
	"price_usd" numeric,
	"currency" text DEFAULT 'USD' NOT NULL,
	"reserve_met" boolean,
	"bid_count" integer,
	"mileage_at_sale" integer,
	"condition_notes" text,
	"raw" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sales_source_url_unique" UNIQUE("source_url")
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vin" text,
	"generation" text NOT NULL,
	"model_year" integer NOT NULL,
	"trim" text NOT NULL,
	"body" text NOT NULL,
	"transmission" text NOT NULL,
	"exterior_color" text,
	"exterior_pts" boolean,
	"interior_color" text,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appraisals_fingerprint_idx" ON "appraisals" USING btree ("request_fingerprint","created_at");--> statement-breakpoint
CREATE INDEX "appraisals_payer_fingerprint_idx" ON "appraisals" USING btree ("payer_address","request_fingerprint","created_at");--> statement-breakpoint
CREATE INDEX "sales_sold_at_idx" ON "sales" USING btree ("sold_at");--> statement-breakpoint
CREATE INDEX "sales_source_idx" ON "sales" USING btree ("source","source_listing_id");--> statement-breakpoint
CREATE UNIQUE INDEX "vehicles_vin_unique" ON "vehicles" USING btree ("vin") WHERE "vehicles"."vin" is not null;--> statement-breakpoint
CREATE INDEX "vehicles_search_idx" ON "vehicles" USING btree ("generation","model_year","trim","transmission");