# Obra al día

Sistema de gestión para electricistas que trabajan por su cuenta: agenda de turnos, trabajos e historial por cliente, presupuestos y pagos. Se desarrolla junto a un electricista real, que es su primer usuario.

**Stack:** Node.js · Express · MySQL

Ver el [relevamiento con el usuario](docs/relevamiento.md): situación actual, necesidades y decisiones de diseño.

## Estado

- [x] Estructura inicial del proyecto (servidor Express y conexión a MySQL)
- [x] Relevamiento con el usuario
- [ ] Etapa 1: agenda de turnos (clientes, trabajos, turnos, confirmación por WhatsApp)
- [ ] Etapa 2: historial de clientes y detalle de trabajos (materiales, horas, fotos)
- [ ] Etapa 3: presupuestos en PDF
- [ ] Etapa 4: pagos, señas y saldos

> La base de datos actual viene de la primera versión del proyecto (turnos para una peluquería) y se va a rediseñar en la etapa 1 según el relevamiento.

## Cómo correrlo

1. Instalar dependencias: `npm install`
2. En MySQL Workbench, ejecutar `db/schema.sql` y después `db/datos-prueba.sql`
3. Copiar `.env.example` como `.env` y poner tu contraseña de MySQL
4. `npm run dev` y abrir http://localhost:3000/api/salud

## API

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/salud` | Verifica que el servidor y la base estén conectados |
| GET | `/api/servicios` | Lista los servicios (versión inicial, se reemplaza en la etapa 1) |
