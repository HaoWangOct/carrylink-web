-- Date-only drafts do not imply scheduled flights, eligibility or publication.
CREATE TYPE "DraftKind" AS ENUM ('trip', 'request');
CREATE TABLE listing_drafts (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  kind "DraftKind" NOT NULL,
  origin varchar(32) NOT NULL,
  destination varchar(32) NOT NULL,
  departure date,
  arrival date NOT NULL,
  weight_grams integer NOT NULL,
  volume_cm3 integer NOT NULL,
  item varchar(300),
  area varchar(300),
  length_mm integer,
  width_mm integer,
  height_mm integer,
  version integer NOT NULL DEFAULT 1,
  updated_at timestamptz(6) NOT NULL,
  CONSTRAINT draft_shape CHECK (
    origin <> destination AND weight_grams > 0 AND volume_cm3 > 0 AND version > 0 AND
    ((kind = 'trip' AND departure IS NOT NULL AND arrival >= departure AND
      item IS NULL AND area IS NULL AND length_mm IS NULL AND width_mm IS NULL AND height_mm IS NULL)
    OR (kind = 'request' AND departure IS NULL AND
      item IS NOT NULL AND btrim(item) <> '' AND area IS NOT NULL AND btrim(area) <> '' AND
      length_mm IS NOT NULL AND length_mm > 0 AND width_mm IS NOT NULL AND width_mm > 0 AND height_mm IS NOT NULL AND height_mm > 0))
  )
);
CREATE INDEX listing_drafts_owner_id_updated_at_idx ON listing_drafts (owner_id, updated_at);
