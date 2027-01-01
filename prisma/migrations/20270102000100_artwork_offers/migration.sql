ALTER TABLE public."Artwork" ADD COLUMN "offers" JSONB NOT NULL DEFAULT '[]'::jsonb;
