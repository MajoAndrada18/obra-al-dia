-- ===================================================
-- Datos de prueba (clientes y trabajos inventados)
-- Ejecutalo después de schema.sql
-- ===================================================
USE obra_al_dia;

INSERT INTO clientes (nombre, telefono, direccion, notas) VALUES
  ('Marta Gómez',       '3815550101', 'Las Heras 1250, San Miguel de Tucumán', 'Tiene perro, avisar antes de llegar'),
  ('Kiosco El Sol',     '3815550102', 'Av. Aconquija 800, Yerba Buena',        NULL),
  ('Roberto Díaz',      '3815550103', 'Barrio Policial, casa 14',              'Prefiere que lo llamen, no usa WhatsApp');

INSERT INTO trabajos (cliente_id, titulo, descripcion, direccion, estado) VALUES
  (1, 'Instalación eléctrica cocina', 'Agregar 4 tomas y cambiar el tablero', NULL, 'en_curso'),
  (2, 'Revisión de tablero',          'Salta la térmica cuando prenden la heladera', NULL, 'pendiente'),
  (3, 'Cableado de quincho',          'Iluminación y tomas para el quincho nuevo', 'Barrio Policial, casa 14 (fondo)', 'pendiente');

-- Turnos para la primera semana de diciembre de 2026
INSERT INTO turnos (trabajo_id, fecha, hora_inicio, duracion_min, estado, notas) VALUES
  (1, '2026-12-02', '08:00', 480, 'programado', 'Llevar cable de 2,5 mm'),
  (1, '2026-12-03', '08:00', 240, 'programado', NULL),
  (2, '2026-12-03', '14:00', 120, 'programado', NULL),
  (3, '2026-12-04', '09:00', 720, 'programado', 'Día completo');
