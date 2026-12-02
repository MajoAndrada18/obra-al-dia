-- ===================================================
-- Obra al día: estructura de la base de datos
-- Ejecutalo completo en MySQL Workbench (rayito ⚡)
-- ATENCIÓN: borra la base obra_al_dia si ya existe
-- ===================================================

DROP DATABASE IF EXISTS obra_al_dia;
CREATE DATABASE obra_al_dia CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci;
USE obra_al_dia;

-- Quien usa el sistema (por ahora, solo el electricista)
CREATE TABLE usuarios (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  usuario        VARCHAR(50)  NOT NULL UNIQUE,
  nombre         VARCHAR(100) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  creado_en      DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Sesiones abiertas (una por cada dispositivo donde ingresó).
-- Se guarda el hash del token, no el token: si alguien lee la base, no puede usarlo.
CREATE TABLE sesiones (
  token_hash  CHAR(64) PRIMARY KEY,
  usuario_id  INT      NOT NULL,
  expira_en   DATETIME NOT NULL,
  creado_en   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  INDEX idx_sesiones_expira (expira_en)
);

-- Sus clientes
CREATE TABLE clientes (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  nombre     VARCHAR(100) NOT NULL,
  telefono   VARCHAR(30),                 -- para el link de WhatsApp
  direccion  VARCHAR(150),
  notas      TEXT,
  creado_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_clientes_nombre (nombre)
);

-- Cada trabajo que le hace a un cliente (el "proyecto").
-- La dirección puede no ser la del cliente (ej: un local o una obra).
CREATE TABLE trabajos (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id   INT          NOT NULL,
  titulo       VARCHAR(120) NOT NULL,     -- ej: "Instalación eléctrica cocina"
  descripcion  TEXT,
  direccion    VARCHAR(150),
  estado       ENUM('pendiente', 'en_curso', 'terminado', 'cancelado') NOT NULL DEFAULT 'pendiente',
  monto_manual DECIMAL(12,2),           -- lo que se cobra cuando no hay presupuesto aceptado (ej: un arreglo chico)
  creado_en    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cliente_id) REFERENCES clientes(id),
  INDEX idx_trabajos_estado (estado)
);

-- Los turnos de cada trabajo. Un trabajo largo puede tener varios turnos.
-- No hay duraciones fijas: él estima cuánto va a llevar cada turno (de 30 min a 12 h).
CREATE TABLE turnos (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  trabajo_id    INT      NOT NULL,
  fecha         DATE     NOT NULL,
  hora_inicio   TIME     NOT NULL,
  duracion_min  SMALLINT NOT NULL,
  -- hora_fin se calcula sola a partir del inicio y la duración
  hora_fin      TIME AS (ADDTIME(hora_inicio, SEC_TO_TIME(duracion_min * 60))) STORED,
  estado        ENUM('programado', 'realizado', 'cancelado') NOT NULL DEFAULT 'programado',
  horas_reales  DECIMAL(4,2),           -- las que trabajó de verdad; se cargan al marcarlo realizado
  notas         TEXT,
  creado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id),
  CHECK (duracion_min BETWEEN 30 AND 720),
  INDEX idx_turnos_fecha (fecha, estado)
);

-- Materiales usados en cada trabajo. El precio es opcional: se puede completar después.
CREATE TABLE materiales (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  trabajo_id       INT           NOT NULL,
  nombre           VARCHAR(120)  NOT NULL,   -- ej: "Cable 2,5 mm"
  cantidad         DECIMAL(10,2) NOT NULL,
  unidad           VARCHAR(20),              -- ej: "m", "u", "rollo"
  precio_unitario  DECIMAL(12,2),
  creado_en        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE,
  INDEX idx_materiales_nombre (nombre)       -- para sugerir los materiales frecuentes
);

-- Fotos de cada trabajo. El archivo se guarda en la carpeta fotos/ del servidor;
-- acá queda solo su nombre.
CREATE TABLE fotos (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  trabajo_id   INT          NOT NULL,
  archivo      VARCHAR(64)  NOT NULL UNIQUE,
  descripcion  VARCHAR(150),
  creado_en    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE
);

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
  ultimo_recibo       INT          NOT NULL DEFAULT 0,      -- solo avanza: un recibo borrado no deja reutilizar su número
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
