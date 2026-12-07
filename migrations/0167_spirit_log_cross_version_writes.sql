-- Both Spirit Log versions can write to a database that has been upgraded.
DO $spirit_compat$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'spirit_entries' AND column_name = 'occurred_at'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'spirit_entries' AND column_name = 'entry_date'
  ) THEN
    RETURN;
  END IF;

  CREATE OR REPLACE FUNCTION public.sync_spirit_entry_versions()
  RETURNS trigger LANGUAGE plpgsql AS $sync$
  BEGIN
    IF TG_OP = 'INSERT' THEN
      IF NEW.occurred_at IS NULL THEN
        NEW.occurred_at := NEW.entry_date::timestamp;
        NEW.entry_type := CASE WHEN NEW.kind IN ('bible_study', 'prayer') THEN NEW.kind ELSE 'reflection' END;
        NEW.source_reference := NEW.scripture;
      ELSE
        NEW.entry_date := NEW.occurred_at::date;
        NEW.kind := NEW.entry_type;
        NEW.scripture := left(NEW.source_reference, 300);
      END IF;
      RETURN NEW;
    END IF;

    IF NEW.entry_date IS DISTINCT FROM OLD.entry_date THEN
      NEW.occurred_at := NEW.entry_date + OLD.occurred_at::time;
    ELSIF NEW.occurred_at IS DISTINCT FROM OLD.occurred_at THEN
      NEW.entry_date := NEW.occurred_at::date;
    END IF;

    IF NEW.kind IS DISTINCT FROM OLD.kind THEN
      NEW.entry_type := CASE WHEN NEW.kind IN ('bible_study', 'prayer') THEN NEW.kind ELSE 'reflection' END;
    ELSIF NEW.entry_type IS DISTINCT FROM OLD.entry_type THEN
      NEW.kind := NEW.entry_type;
    END IF;

    IF NEW.scripture IS DISTINCT FROM OLD.scripture THEN
      NEW.source_reference := NEW.scripture;
    ELSIF NEW.source_reference IS DISTINCT FROM OLD.source_reference THEN
      NEW.scripture := left(NEW.source_reference, 300);
    END IF;
    RETURN NEW;
  END
  $sync$;

  -- Rows made by the newer app may be missing fields the original UI expects.
  UPDATE public.spirit_entries
  SET entry_date = coalesce(entry_date, occurred_at::date),
      kind = coalesce(kind, entry_type),
      scripture = CASE WHEN entry_date IS NULL AND kind IS NULL THEN left(source_reference, 300) ELSE scripture END
  WHERE entry_date IS NULL OR kind IS NULL;

  DROP TRIGGER IF EXISTS sync_spirit_entry_versions ON public.spirit_entries;
  CREATE TRIGGER sync_spirit_entry_versions
    BEFORE INSERT OR UPDATE ON public.spirit_entries
    FOR EACH ROW EXECUTE FUNCTION public.sync_spirit_entry_versions();
END
$spirit_compat$;
