-- Add FK constraint for SelfRating.empUserId -> User (safe, skips if already exists)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'SelfRating_empUserId_fkey'
      AND table_name = 'SelfRating'
  ) THEN
    ALTER TABLE "SelfRating" ADD CONSTRAINT "SelfRating_empUserId_fkey"
      FOREIGN KEY ("empUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
