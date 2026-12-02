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

## Cómo correrlo

1. Instalar dependencias: `npm install`
2. En MySQL Workbench, ejecutar `db/schema.sql` y después `db/datos-prueba.sql`
3. Copiar `.env.example` como `.env` y poner tu contraseña de MySQL
4. `npm run dev` y abrir http://localhost:3000 (la agenda). Los datos de prueba tienen turnos el 2, 3 y 4 de diciembre de 2026

## API

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/salud` | Verifica que el servidor y la base estén conectados |
| GET | `/api/clientes?buscar=` | Lista clientes, con búsqueda por nombre o teléfono |
| GET | `/api/clientes/:id` | Un cliente con su historial de trabajos |
| POST / PUT | `/api/clientes` · `/api/clientes/:id` | Crea o modifica un cliente |
| GET | `/api/trabajos?estado=&cliente_id=` | Lista trabajos, con filtros |
| GET | `/api/trabajos/:id` | Un trabajo con su cliente y sus turnos |
| POST / PUT | `/api/trabajos` · `/api/trabajos/:id` | Crea o modifica un trabajo |
| GET | `/api/turnos?desde=&hasta=` | La agenda entre dos fechas (sin fechas: hoy) |
| POST / PUT | `/api/turnos` · `/api/turnos/:id` | Agenda, reprograma, completa o cancela un turno |

Un turno nuevo o reprogramado que se superpone con otro activo se rechaza con `409` y el detalle del turno en conflicto. Un turno tiene que terminar a las 00:00 como mucho: si un trabajo sigue al otro día, se cargan dos turnos.
