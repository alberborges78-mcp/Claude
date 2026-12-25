-- Reversão funcional. Preserva todas as linhas e os identificadores já derivados.
-- Suspender novas entradas durante a reversão do Worker e deste lote.
DROP TRIGGER IF EXISTS event_open_reg_require_identity;
DROP INDEX IF EXISTS event_open_reg_event_mac;
DROP INDEX IF EXISTS event_open_reg_event_email;
DROP INDEX IF EXISTS event_open_reg_event_phone;
