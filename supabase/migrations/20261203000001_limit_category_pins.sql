BEGIN;

-- Serialize new pins per account so simultaneous writes respect the limit.
LOCK TABLE public.notes IN SHARE ROW EXCLUSIVE MODE;

WITH ranked_pins AS (
  SELECT id, row_number() OVER (
    PARTITION BY user_id, type
    ORDER BY pinned_at DESC NULLS LAST, created_at DESC, id
  ) AS position
  FROM public.notes
  WHERE pinned AND deleted_at IS NULL
)
UPDATE public.notes AS note
SET pinned = FALSE, pinned_at = NULL
FROM ranked_pins
WHERE note.id = ranked_pins.id AND ranked_pins.position > 2;

CREATE FUNCTION public.enforce_note_pin_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NOT NEW.pinned OR NEW.deleted_at IS NOT NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.pinned AND OLD.type = NEW.type THEN
    RETURN NEW;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('messynotes:pins:' || NEW.user_id::text, 0)
  );

  IF (
    SELECT count(*)
    FROM public.notes
    WHERE user_id = NEW.user_id AND type = NEW.type
      AND pinned AND deleted_at IS NULL AND id <> NEW.id
  ) >= 2 THEN
    NEW.pinned := FALSE;
    NEW.pinned_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- Trigger names sort alphabetically. Run after trg_notes_before_write.
CREATE TRIGGER trg_notes_enforce_pin_limit
  BEFORE INSERT OR UPDATE ON public.notes
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_note_pin_limit();

COMMIT;
