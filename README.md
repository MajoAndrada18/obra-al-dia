# Obra al día

Sistema de gestión para electricistas que trabajan por su cuenta: agenda de turnos, trabajos e historial por cliente, presupuestos y pagos. Se desarrolla junto a un electricista real, que es su primer usuario.

**Stack:** Node.js · Express · MySQL · PDFKit (PDF de presupuestos y recibos)

Ver el [relevamiento con el usuario](docs/relevamiento.md): situación actual, necesidades y decisiones de diseño.

## Estado

- [x] Estructura inicial del proyecto (servidor Express y conexión a MySQL)
- [x] Relevamiento con el usuario
- [x] Etapa 1: agenda de turnos (login, clientes, trabajos, turnos, confirmación por WhatsApp). Las vistas de día y semana se reemplazaron por un calendario del mes, a pedido del usuario
- [x] Etapa 2: historial de clientes y detalle de trabajos (materiales, horas, fotos)
- [x] Etapa 3: presupuestos en PDF
- [x] Etapa 4: pagos, señas y saldos

## Cómo correrlo

1. Instalar dependencias: `npm install`
2. En MySQL Workbench, ejecutar `db/schema.sql` y después `db/datos-prueba.sql`. Si ya tenías una base de una versión anterior, en lugar de recrearla podés ejecutar los archivos de `db/actualizaciones/`, que agregan lo nuevo sin borrar datos
3. Copiar `.env.example` como `.env` y poner tu contraseña de MySQL
4. Crear el usuario para ingresar: `npm run crear-usuario` (pide usuario, nombre y contraseña). Con un usuario que ya existe, le cambia la contraseña
5. `npm run dev` y abrir http://localhost:3000. Los datos de prueba tienen turnos el 2, 3 y 4 de diciembre de 2026

## API

Todas las rutas, salvo `/api/salud` y las de `/api/auth`, piden haber ingresado y si no responden `401`. Después de 5 contraseñas incorrectas seguidas, el ingreso se bloquea 15 minutos.

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/salud` | Verifica que el servidor y la base estén conectados |
| POST | `/api/auth/ingresar` | Ingresa con `{ usuario, password }` y deja la sesión en una cookie (30 días) |
| POST | `/api/auth/salir` | Cierra la sesión |
| GET | `/api/auth/yo` | El usuario que ingresó |
| GET | `/api/clientes?buscar=` | Lista clientes con su cantidad de trabajos, último y próximo turno. Busca por nombre, teléfono o dirección |
| GET | `/api/clientes/:id` | Un cliente con su historial de trabajos |
| POST / PUT | `/api/clientes` · `/api/clientes/:id` | Crea o modifica un cliente |
| GET | `/api/trabajos?estado=&cliente_id=` | Lista trabajos, con filtros |
| GET | `/api/trabajos/:id` | Un trabajo con su cliente, turnos, materiales, fotos y totales (horas y plata en materiales) |
| POST / PUT | `/api/trabajos` · `/api/trabajos/:id` | Crea o modifica un trabajo |
| GET | `/api/turnos?desde=&hasta=` | La agenda entre dos fechas (sin fechas: hoy) |
| POST / PUT | `/api/turnos` · `/api/turnos/:id` | Agenda, reprograma, completa o cancela un turno. Al completarlo se guardan las `horas_reales` |
| GET | `/api/materiales/frecuentes` | Materiales ya usados, con su última unidad y precio, para sugerir |
| POST / PUT / DELETE | `/api/materiales` · `/api/materiales/:id` | Agrega, corrige o borra un material de un trabajo (el precio es opcional) |
| POST | `/api/fotos?trabajo_id=&descripcion=` | Sube una foto (cuerpo: JPEG, hasta 3 MB). La app la achica antes de subirla |
| GET | `/api/fotos/:id/imagen` | El archivo de una foto |
| PUT / DELETE | `/api/fotos/:id` | Cambia la descripción o borra la foto |
| GET / PUT | `/api/configuracion` | Datos del electricista y valores por defecto de los presupuestos |
| POST / GET / DELETE | `/api/configuracion/logo` | Sube (PNG o JPEG), muestra o quita el logo |
| GET | `/api/presupuestos?trabajo_id=` | Los presupuestos de un trabajo, con su estado y total |
| GET | `/api/presupuestos/frecuentes` | Materiales y mano de obra ya usados, con su último precio |
| GET | `/api/presupuestos/pendientes` | Presupuestos enviados que esperan respuesta (para el inicio) |
| POST | `/api/presupuestos` | Crea un borrador con los materiales del trabajo |
| GET / PUT / DELETE | `/api/presupuestos/:id` | Lee, guarda o descarta un borrador (los enviados no se modifican) |
| PUT | `/api/presupuestos/:id/estado` | Pasa a enviado, aceptado o rechazado ("vencido" se calcula solo) |
| POST | `/api/presupuestos/:id/version` | Copia un presupuesto enviado como versión nueva, para hacerle cambios |
| GET | `/api/presupuestos/:id/pdf` | El PDF (`?descargar=1` para bajarlo) |
| GET | `/api/cobros/deudas` | Lo que te deben: trabajos con saldo pendiente, primero los más antiguos |
| GET | `/api/cobros/trabajo/:id` | La cuenta de un trabajo: total a cobrar, pagado, saldo, adicionales y pagos |
| PUT | `/api/cobros/trabajo/:id/monto` | Monto a cobrar cuando no hay presupuesto aceptado |
| POST / DELETE | `/api/cobros/adicionales` · `/api/cobros/adicionales/:id` | Agrega o borra un adicional del trabajo |
| POST / DELETE | `/api/cobros/pagos` · `/api/cobros/pagos/:id` | Registra o borra un pago (el número de recibo nunca se reutiliza) |
| GET | `/api/cobros/pagos/:id/recibo` | El recibo en PDF (`?descargar=1` para bajarlo) |

Un turno nuevo o reprogramado que se superpone con otro activo se rechaza con `409` y el detalle del turno en conflicto. Un turno tiene que terminar a las 00:00 como mucho: si un trabajo sigue al otro día, se cargan dos turnos.

Las fotos se guardan en la carpeta `fotos/` (o en la que indique la variable `FOTOS_DIR`), que no se sube a git.
