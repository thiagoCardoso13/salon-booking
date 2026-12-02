-- A professional cannot have two confirmed bookings that overlap in time.
-- btree_gist lets a GiST index combine "=" on professional_id with "&&" on the time range.
-- Ranges are half-open [start, end), so back-to-back bookings are allowed.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_no_overlap"
  EXCLUDE USING gist (
    "professional_id" WITH =,
    tstzrange("starts_at", "ends_at") WITH &&
  ) WHERE ("status" = 'confirmed');
