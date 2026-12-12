# Nails by Dani: sitio web

Página de una sola sección para el salón **Nails by Dani**, con un panel privado en `/admin`. Desde el panel, Dani puede editar:

- **Servicios**: nombre, precio y duración aproximada (opcional).
- **Galería**: subir, borrar, reordenar y describir fotos.
- **Horario y contacto**: horario, WhatsApp, teléfono, Instagram, dirección, moneda y frase de presentación.

Los cambios de orden, los borrados y las ediciones se aplican al pulsar **«Guardar cambios»**, en una sola petición. Las fotos nuevas se suben al momento.

Funciona con **PHP 8** y archivos JSON, sin base de datos ni servicios externos. Está pensado para **InfinityFree** (gratis) y sirve en cualquier hosting con PHP y Apache.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html`, `css/`, `js/` | Página pública |
| `admin/` | Panel de administración: login y edición |
| `api/*.php` | API: `content`, `login`, `logout`, `site`, `gallery` |
| `includes/bootstrap.php` | Sesión, almacenamiento, validación y límite de intentos |
| `data/` | Datos (protegida): `seed.json` (datos iniciales), `site.json` (se crea al guardar), `config.php` (usuario y contraseña cifrada) |
| `uploads/` | Fotos subidas desde el panel (se bloquea cualquier archivo de código) |
| `img/`, `fonts/` | Logo, fotos iniciales y tipografías locales |
| `.htaccess` | URLs de la API, carpetas protegidas y cabeceras de seguridad |
| `router.php` | Solo para pruebas locales |
| `scripts/crear-admin.php` | Crea o cambia el usuario del panel |

Los colores y las tipografías se cambian en el bloque `:root` al inicio de `css/styles.css`.

## Probar en tu computadora

1. Crea un usuario de prueba (o usa el que ya existe en `data/config.php`; ver `.env.local`):
   ```powershell
   php scripts/crear-admin.php
   ```
2. Arranca el servidor:
   ```powershell
   php -d extension=gd -S localhost:8000 router.php
   ```
3. Abre http://localhost:8000. El panel está en http://localhost:8000/admin.

Para volver a los datos iniciales, borra `data/site.json` y el contenido de `uploads/` (menos `.htaccess`).

## Publicar en InfinityFree

1. **Crea la cuenta y el hosting.** En [infinityfree.com](https://www.infinityfree.com), regístrate y pulsa **Create Account**. Elige un subdominio gratis (por ejemplo `nailsbydani.rf.gd`) o tu propio dominio.
2. **Activa HTTPS.** En el panel de InfinityFree, entra en **Free SSL Certificates**, emite el certificado para tu dominio e instálalo. Sin HTTPS la sesión del panel es menos segura.
3. **Crea el usuario de Dani en tu computadora.** Este paso reemplaza al usuario de prueba:
   ```powershell
   php scripts/crear-admin.php
   ```
   Esto genera `data/config.php` con la contraseña cifrada. La contraseña nunca se guarda en texto.
4. **La forma rápida:** arma el ZIP con
   ```powershell
   php -d extension=zip scripts/empaquetar.php
   ```
   Luego, en el File Manager de InfinityFree, entra en `htdocs`, borra el `index2.html` de bienvenida si existe, sube `publicar/nails-by-dani.zip` y extráelo ahí mismo (clic derecho → *Extract*). El script no deja empaquetar si `data/config.php` todavía tiene la contraseña de prueba.

   **O a mano: sube los archivos a la carpeta `htdocs`.** Usa el **Online File Manager** de InfinityFree o FileZilla con los datos de FTP de tu cuenta. Sube:
   - `.htaccess` (si no lo ves, activa «mostrar archivos ocultos»), `index.html`
   - las carpetas `admin/`, `api/`, `css/`, `js/`, `fonts/`, `img/`, `includes/`
   - `data/`, con solo `.htaccess`, `seed.json` y `config.php`. **No subas** el `site.json` de tus pruebas, salvo que quieras publicar esos datos.
   - `uploads/`, con solo `.htaccess`
   
   **No subas** `capturas/`, `.env.local`, `.local-data/`, `.git/`, `router.php` ni `scripts/`.
5. Abre `https://tu-dominio/` y luego `https://tu-dominio/admin` para entrar con el usuario del paso 3.

> InfinityFree puede tardar un rato en activar el dominio y el SSL la primera vez. Comprueba también que la página abre desde Cuba: un teléfono con datos móviles y sin VPN.

### Cambiar la contraseña del panel
Ejecuta `php scripts/crear-admin.php` otra vez y vuelve a subir `data/config.php`. Las sesiones abiertas siguen hasta que caduquen (7 días) o hasta que se cierre la sesión.

### Copia de seguridad
Todo el contenido editable está en `htdocs/data/site.json` y `htdocs/uploads/`. Descarga esas dos cosas de vez en cuando.

## Seguridad
- La contraseña se guarda solo como hash (`password_hash`).
- La sesión de PHP usa una cookie `HttpOnly`, `SameSite=Strict` y `Secure` con HTTPS, y dura 7 días.
- Tras 5 intentos fallidos de login, ese acceso queda bloqueado 15 minutos.
- Las peticiones que modifican datos verifican que vengan del mismo sitio. Todos los campos se validan en el servidor.
- Las fotos se validan por su contenido real y se vuelven a codificar con GD, lo que elimina metadatos y cualquier contenido extraño. Se guardan con un nombre aleatorio y en `uploads/` no se ejecuta código.
- `data/`, `includes/` y `scripts/` no son accesibles desde la web. Hay cabeceras de seguridad y una Content-Security-Policy en `.htaccess`.

## Pendiente
- Pedirle a Dani el logo en alta resolución y reemplazar `img/logo.png`.
- Poner los precios reales desde el panel.
- Confirmar qué días abre. Por defecto: lunes a sábado, de 9:00 a.m. a 5:00 p.m.
