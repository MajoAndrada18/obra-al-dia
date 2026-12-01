-- ===================================================
-- Datos de prueba: una peluquería de ejemplo
-- Ejecutalo después de schema.sql
-- ===================================================
USE obra_al_dia;

INSERT INTO servicios (nombre, duracion_min, precio) VALUES
  ('Corte de pelo',        30, 12000),
  ('Corte y peinado',      60, 20000),
  ('Color',                90, 35000),
  ('Alisado',             120, 50000);

-- Martes a viernes: 9 a 13 y 16 a 20. Sábado: 9 a 14.
INSERT INTO horarios (dia_semana, hora_inicio, hora_fin) VALUES
  (2, '09:00', '13:00'), (2, '16:00', '20:00'),
  (3, '09:00', '13:00'), (3, '16:00', '20:00'),
  (4, '09:00', '13:00'), (4, '16:00', '20:00'),
  (5, '09:00', '13:00'), (5, '16:00', '20:00'),
  (6, '09:00', '14:00');

INSERT INTO bloqueos (fecha, motivo) VALUES
  ('2026-12-08', 'Feriado: Inmaculada Concepción'),
  ('2026-12-25', 'Navidad');
