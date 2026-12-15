-- =============================================================================
-- Migration 081: work board access for Alfred (manager, NeoSleep)
--
-- The work board opens only to active platform.users rows with role owner,
-- admin or support (db/platformAdmin.ts isPlatformStaff). Alfred's tenant
-- account (alfred.jan@neosleepcare.com, role manager) has no such row, so
-- he cannot open the board or be assigned a ticket. This adds a support row:
-- the smallest platform role that opens the board, and it does not touch his
-- tenant role. Rosa (support) can then assign him work from the board.
--
-- Idempotent: inserts only when no platform row exists for the email, and
-- never changes a row that is already there (its role stays as it is).
--
-- ROLLBACK SQL:
--   UPDATE platform.users SET is_active = false
--    WHERE lower(email) = lower('alfred.jan@neosleepcare.com') AND role = 'support';
-- =============================================================================

INSERT INTO platform.users (email, name, role)
SELECT lower('alfred.jan@neosleepcare.com'), 'Alfred Jan', 'support'
 WHERE NOT EXISTS (
   SELECT 1 FROM platform.users WHERE lower(email) = lower('alfred.jan@neosleepcare.com')
 );
