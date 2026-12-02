-- ===================================================
-- Actualización para una base creada antes de la etapa 3.
-- Agrega configuración y presupuestos SIN borrar los datos.
-- Si la base se crea de cero con schema.sql, esto no hace falta.
-- ===================================================
USE obra_al_dia;

-- Datos del electricista para los presupuestos. Hay una sola fila (id = 1).
CREATE TABLE configuracion (
  id                  TINYINT PRIMARY KEY DEFAULT 1,
  nombre              VARCHAR(120),             -- ej: "Juan Pérez — Electricista"
  telefono            VARCHAR(30),
  email               VARCHAR(120),
  matricula           VARCHAR(50),
  cuit                VARCHAR(20),
  logo_archivo        VARCHAR(64),              -- en la carpeta de archivos, como las fotos
  validez_dias        SMALLINT     NOT NULL DEFAULT 15,
  forma_pago_defecto  VARCHAR(500),
  notas_defecto       VARCHAR(1000),
  cobra_iva           BOOLEAN      NOT NULL DEFAULT FALSE,  -- monotributista: sin IVA
  CHECK (id = 1)
);
INSERT INTO configuracion (id, validez_dias, forma_pago_defecto)
VALUES (1, 15, '50 % de seña al aceptar el presupuesto y el saldo al terminar el trabajo.');

-- Presupuestos de cada trabajo. Cada cambio pedido por el cliente es una versión nueva
-- con el mismo número; la anterior queda "reemplazado" cuando se envía la nueva.
-- "Vencido" no se guarda: se calcula (enviado y pasada la validez).
CREATE TABLE presupuestos (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  numero           INT          NOT NULL,
  version          SMALLINT     NOT NULL DEFAULT 1,
  trabajo_id       INT          NOT NULL,
  reemplaza_a      INT,                       -- la versión anterior, si es una versión nueva
  estado           ENUM('borrador', 'enviado', 'aceptado', 'rechazado', 'reemplazado') NOT NULL DEFAULT 'borrador',
  fecha            DATE         NOT NULL,
  validez_dias     SMALLINT     NOT NULL,
  forma_pago       VARCHAR(500),
  notas            VARCHAR(1000),
  descuento_tipo   ENUM('porcentaje', 'monto'),
  descuento_valor  DECIMAL(12,2),
  con_iva          BOOLEAN      NOT NULL DEFAULT FALSE,
  enviado_en       DATETIME,
  creado_en        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_presupuesto_version (numero, version),
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id),
  FOREIGN KEY (reemplaza_a) REFERENCES presupuestos(id)
);

-- Renglones de cada presupuesto: materiales o mano de obra.
-- El precio puede quedar vacío mientras es borrador, pero hace falta para enviarlo.
CREATE TABLE presupuesto_items (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  presupuesto_id   INT           NOT NULL,
  tipo             ENUM('material', 'mano_obra') NOT NULL,
  descripcion      VARCHAR(200)  NOT NULL,
  cantidad         DECIMAL(10,2) NOT NULL,
  unidad           VARCHAR(20),
  precio_unitario  DECIMAL(12,2),
  orden            SMALLINT      NOT NULL DEFAULT 0,
  FOREIGN KEY (presupuesto_id) REFERENCES presupuestos(id) ON DELETE CASCADE,
  INDEX idx_items_descripcion (descripcion)  -- para sugerir la mano de obra frecuente
);
