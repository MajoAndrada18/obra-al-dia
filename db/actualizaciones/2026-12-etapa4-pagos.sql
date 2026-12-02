-- ===================================================
-- Actualización para una base creada antes de la etapa 4.
-- Agrega adicionales y pagos SIN borrar los datos.
-- Si la base se crea de cero con schema.sql, esto no hace falta.
-- ===================================================
USE obra_al_dia;

ALTER TABLE trabajos ADD COLUMN monto_manual DECIMAL(12,2) AFTER estado;
ALTER TABLE configuracion ADD COLUMN ultimo_recibo INT NOT NULL DEFAULT 0;

-- Adicionales que surgen durante la obra ("ya que estás, poneme dos tomas más").
-- Se suman a lo que el cliente debe por el trabajo.
CREATE TABLE adicionales (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  trabajo_id   INT           NOT NULL,
  descripcion  VARCHAR(200)  NOT NULL,
  monto        DECIMAL(12,2) NOT NULL,
  fecha        DATE          NOT NULL,
  creado_en    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE
);

-- Pagos de los clientes. Cada uno tiene su número de recibo.
CREATE TABLE pagos (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  trabajo_id     INT           NOT NULL,
  numero_recibo  INT           NOT NULL UNIQUE,
  fecha          DATE          NOT NULL,
  monto          DECIMAL(12,2) NOT NULL,
  medio          ENUM('efectivo', 'transferencia', 'mercado_pago', 'otro') NOT NULL,
  nota           VARCHAR(300),
  creado_en      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id),
  INDEX idx_pagos_trabajo (trabajo_id, fecha)
);
