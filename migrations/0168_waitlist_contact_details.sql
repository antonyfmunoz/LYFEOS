ALTER TABLE "waitlist_emails"
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "phone" text;
