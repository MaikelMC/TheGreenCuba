ALTER TABLE "places" ALTER COLUMN "verificado" SET DEFAULT true;--> statement-breakpoint
UPDATE "places" SET "verificado" = true, "verificado_en" = COALESCE("verificado_en", now()) WHERE "verificado" = false;
