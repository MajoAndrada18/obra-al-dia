-- ===================================================
-- Obra al día: estructura de la base de datos
-- Ejecutalo completo en MySQL Workbench (rayito ⚡)
-- ===================================================

DROP DATABASE IF EXISTS obra_al_dia;
CREATE DATABASE obra_al_dia CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci;
USE obra_al_dia;

-- Lo que ofrece el negocio (corte, color, etc.)
CREATE TABLE servicios (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  nombre        VARCHAR(80)   NOT NULL,
  duracion_min  SMALLINT      NOT NULL,          -- cuánto dura, en minutos
  precio        DECIMAL(10,2) NOT NULL,
  activo        BOOLEAN       NOT NULL DEFAULT TRUE
);

-- Días y horas en que atiende. Un día puede tener dos franjas
-- (ej: mañana 9 a 13 y tarde 16 a 20). dia_semana: 0 = domingo ... 6 = sábado
CREATE TABLE horarios (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  dia_semana   TINYINT NOT NULL,
  hora_inicio  TIME    NOT NULL,
  hora_fin     TIME    NOT NULL,
  CHECK (dia_semana BETWEEN 0 AND 6),
  CHECK (hora_fin > hora_inicio)
);

-- Días puntuales en que NO se atiende (feriados, vacaciones)
CREATE TABLE bloqueos (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  fecha   DATE         NOT NULL UNIQUE,
  motivo  VARCHAR(120)
);

-- Las reservas
CREATE TABLE turnos (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  servicio_id       INT          NOT NULL,
  fecha             DATE         NOT NULL,
  hora_inicio       TIME         NOT NULL,
  hora_fin          TIME         NOT NULL,       -- se calcula con la duración del servicio
  cliente_nombre    VARCHAR(100) NOT NULL,
  cliente_telefono  VARCHAR(30)  NOT NULL,
  estado            ENUM('confirmado', 'cancelado') NOT NULL DEFAULT 'confirmado',
  creado_en         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (servicio_id) REFERENCES servicios(id),
  INDEX idx_turnos_fecha (fecha, estado)
);
