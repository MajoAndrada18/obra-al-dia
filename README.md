# Agendame

Sistema de turnos online para negocios (peluquerías, consultorios, estudios). El cliente elige servicio, día y horario; el negocio ve y administra los turnos desde un panel.

**Stack:** Node.js · Express · MySQL

## Estado

- [x] Etapa 1a: estructura del proyecto, base de datos y listado de servicios
- [ ] Etapa 1b: horarios disponibles y reservas (sin superposición)
- [ ] Etapa 2: página de reservas para el cliente
- [ ] Etapa 3: panel del negocio con login
- [ ] Etapa 4: demo online

## Cómo correrlo

1. Instalar dependencias: `npm install`
2. En MySQL Workbench, ejecutar `db/schema.sql` y después `db/datos-prueba.sql`
3. Copiar `.env.example` como `.env` y poner tu contraseña de MySQL
4. `npm run dev` y abrir http://localhost:3000/api/servicios

## API

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/salud` | Verifica que el servidor y la base estén conectados |
| GET | `/api/servicios` | Lista los servicios activos |
