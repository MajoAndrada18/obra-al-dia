-- ===================================================
-- Actualización para una base creada antes de la etapa 2 (parte 2).
-- Agrega materiales, horas reales y fotos SIN borrar los datos.
-- Si la base se crea de cero con schema.sql, esto no hace falta.
-- ===================================================
USE obra_al_dia;

ALTER TABLE turnos ADD COLUMN horas_reales DECIMAL(4,2) AFTER estado;

CREATE TABLE materiales (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  trabajo_id       INT           NOT NULL,
  nombre           VARCHAR(120)  NOT NULL,
  cantidad         DECIMAL(10,2) NOT NULL,
  unidad           VARCHAR(20),
  precio_unitario  DECIMAL(12,2),
  creado_en        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE,
  INDEX idx_materiales_nombre (nombre)
);

CREATE TABLE fotos (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  trabajo_id   INT          NOT NULL,
  archivo      VARCHAR(64)  NOT NULL UNIQUE,
  descripcion  VARCHAR(150),
  creado_en    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE
);
