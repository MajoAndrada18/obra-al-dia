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
  notas         TEXT,
  creado_en     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (trabajo_id) REFERENCES trabajos(id),
  CHECK (duracion_min BETWEEN 30 AND 720),
  INDEX idx_turnos_fecha (fecha, estado)
);
