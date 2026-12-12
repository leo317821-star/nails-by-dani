// Genera el hash de la contraseña del panel para la variable ADMIN_PASSWORD_HASH.
// Uso: npm run hash-password -- "tu-contraseña"
import bcrypt from 'bcryptjs';

const password = process.argv[2];
if (!password || password.length < 10) {
  console.error('Escribe una contraseña de al menos 10 caracteres:  npm run hash-password -- "mi-contraseña-segura"');
  process.exit(1);
}
console.log(bcrypt.hashSync(password, 12));
