// Crea el usuario que va a usar el sistema, o le cambia la contraseña si ya existe.
// Uso: npm run crear-usuario
require('dotenv').config({ quiet: true });
const readline = require('readline');
const pool = require('../src/db');
const { cifrarPassword } = require('../src/auth');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const preguntar = (texto) => new Promise((resolver) => rl.question(texto, resolver));

// Pregunta sin mostrar lo que se escribe (para la contraseña)
function preguntarOculto(texto) {
  return new Promise((resolver) => {
    const escribirOriginal = rl._writeToOutput;
    rl._writeToOutput = (s) => {
      // Solo se muestra la pregunta y el salto de línea final, no las teclas
      if (s.includes(texto) || s === '\r\n' || s === '\n') escribirOriginal.call(rl, s);
    };
    rl.question(texto, (respuesta) => {
      rl._writeToOutput = escribirOriginal;
      resolver(respuesta);
    });
  });
}

async function main() {
  console.log('Crear usuario de Obra al día (si ya existe, se cambia la contraseña)\n');

  const usuario = (await preguntar('Usuario (para ingresar, ej: juan): ')).trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,50}$/.test(usuario)) {
    throw new Error('El usuario tiene que tener entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo');
  }

  const [[existente]] = await pool.query('SELECT id, nombre FROM usuarios WHERE usuario = ?', [usuario]);
  let nombre = existente?.nombre;
  if (!existente) {
    nombre = (await preguntar('Nombre completo: ')).trim();
    if (!nombre) throw new Error('El nombre es obligatorio');
  } else {
    console.log(`El usuario "${usuario}" ya existe (${nombre}). Se le va a cambiar la contraseña.`);
  }

  const password = await preguntarOculto('Contraseña (mínimo 8 caracteres): ');
  if (password.length < 8) throw new Error('La contraseña tiene que tener al menos 8 caracteres');
  const repetida = await preguntarOculto('Repetí la contraseña: ');
  if (password !== repetida) throw new Error('Las contraseñas no coinciden');

  const hash = await cifrarPassword(password);
  if (existente) {
    await pool.query('UPDATE usuarios SET password_hash = ? WHERE id = ?', [hash, existente.id]);
    // Por seguridad, se cierran las sesiones abiertas con la contraseña anterior
    await pool.query('DELETE FROM sesiones WHERE usuario_id = ?', [existente.id]);
    console.log(`\nListo: contraseña cambiada para "${usuario}". Hay que volver a ingresar en todos los dispositivos.`);
  } else {
    await pool.query('INSERT INTO usuarios (usuario, nombre, password_hash) VALUES (?, ?, ?)', [usuario, nombre, hash]);
    console.log(`\nListo: usuario "${usuario}" creado. Ya puede ingresar en http://localhost:${process.env.PORT || 3000}`);
  }
}

main()
  .catch((error) => {
    console.error(`\nError: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => {
    rl.close();
    pool.end();
  });
