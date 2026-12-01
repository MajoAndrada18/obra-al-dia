# Relevamiento: Obra al día

Entrevista con el primer usuario, un electricista que trabaja solo, realizada el 1 de diciembre de 2026.

## Situación actual

| Tema | Cómo lo maneja hoy |
|---|---|
| Pedidos de turno | Los clientes le escriben por WhatsApp |
| Organización | Día a día, sin horarios fijos |
| Duración de los trabajos | Muy variable: de 2 a 12 horas |
| Presupuestos | En Excel |
| Pagos (señas y saldos) | En Excel |

## Necesidades

| Tema | Lo que necesita |
|---|---|
| Turnos | Cargarlos él mismo. Sus clientes son de edades muy variadas y no todos usarían una página de reservas |
| Proyectos | El trabajo en sí y el historial por cliente: qué trabajos le hizo y cuándo |
| Detalle de cada trabajo | Materiales usados, horas trabajadas y fotos |
| Presupuestos | Armarlos desde el sistema |
| Pagos | Registrar señas y saldos, y ver quién le debe |
| Dispositivos | Celular (en la obra) y compu |
| Usuarios | Solo él |

**Prioridad:** lo que más le complica hoy son los **turnos**.

## Decisiones de diseño

- **No hay página pública de reservas.** Es una herramienta interna para un solo usuario, con login.
- **No hay duraciones fijas por servicio** (a diferencia de una peluquería). Cada turno lleva una duración estimada que él define al cargarlo.
- **Agenda flexible:** sin horarios de atención fijos; él ubica cada turno en el día que le conviene.
- **Modelo:** cliente → trabajos → turnos de cada trabajo. Un trabajo largo puede ocupar varios turnos.
- **WhatsApp como canal:** un botón arma el mensaje de confirmación del turno para enviárselo al cliente.
- **Responsive:** carga rápida desde el celular; presupuestos y pagos más cómodos desde la compu.

## Plan por etapas

1. **Agenda de turnos:** login, clientes, trabajos y turnos con duración estimada; vista del día y de la semana; confirmación por WhatsApp.
2. **Historial y detalle:** ficha de cliente con sus trabajos; materiales, horas y fotos por trabajo.
3. **Presupuestos:** generados desde el trabajo y descargables en PDF.
4. **Pagos:** señas, saldos y vista de deudas por cliente.
