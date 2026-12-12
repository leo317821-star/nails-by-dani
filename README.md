# Nails by Dani — sitio web

Página de una sola sección para el salón **Nails by Dani**, con un panel privado en `/admin`. Desde el panel, Dani puede editar:

- **Servicios**: nombre, precio y duración aproximada (opcional).
- **Galería**: subir, borrar, reordenar y describir fotos.
- **Horario y contacto**: horario, WhatsApp, teléfono, Instagram, dirección, moneda y frase de presentación.

## Estructura

| Ruta | Qué es |
|---|---|
| `index.html`, `css/`, `js/` | Página pública |
| `admin/` | Panel de administración: login y edición |
| `api/` | Funciones serverless de Vercel (`content`, `login`, `logout`, `site`, `gallery`) |
| `lib/` | Almacenamiento, autenticación, validación y datos iniciales (`seed.json`) |
| `img/`, `fonts/` | Logo, fotos iniciales y tipografías locales (no se carga nada de Google Fonts) |
| `dev-server.js` | Servidor para probar en tu computadora |
| `capturas/` | Capturas originales de Instagram (no se publican) |

Los colores y las tipografías se cambian en el bloque `:root` al inicio de `css/styles.css`.

## Probar en tu computadora

```powershell
npm install
```

```powershell
npm run dev
```

- Página: http://localhost:3000
- Panel: http://localhost:3000/admin. El usuario y la contraseña de prueba están en `.env.local`.

En local, los datos se guardan en `.local-data/`. Borra esa carpeta para volver a los datos iniciales.

## Publicar en Vercel

> ⚠️ **Antes de publicar:**
> - El plan gratis de Vercel (Hobby) es solo para **uso personal / no comercial**. Para un negocio corresponde el plan Pro.
> - Comprueba que la página abre **desde Cuba**: un teléfono con datos móviles y sin VPN.

1. **Sube el proyecto a GitHub.** El `.gitignore` ya excluye `.env.local`, `.local-data/` y `node_modules/`.
2. En [vercel.com](https://vercel.com), entra en **Add New → Project** e importa el repositorio. Framework Preset: **Other**. No cambies nada más.
3. **Agrega el almacenamiento**, en la pestaña **Storage** del proyecto:
   - **Upstash for Redis** (Marketplace): guarda servicios, horario y contacto. Crea las variables `KV_REST_API_URL` y `KV_REST_API_TOKEN` (o `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
   - **Blob**: guarda las fotos que sube Dani. Crea la variable `BLOB_READ_WRITE_TOKEN`.
4. **Crea las variables del panel** en *Settings → Environment Variables*:
   - `ADMIN_USER`: el nombre de usuario de Dani, por ejemplo `dani`.
   - `ADMIN_PASSWORD_HASH`: se genera en tu computadora con:
     ```powershell
     npm run hash-password -- "una-contraseña-larga-y-segura"
     ```
     Copia el resultado (empieza por `$2b$12$…`) y pégalo como valor. **Nunca pegues la contraseña en sí.**
   - `SESSION_SECRET`: un texto aleatorio de 64 caracteres. Puedes generarlo con:
     ```powershell
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```
5. Pulsa **Redeploy** para que tome las variables. La página queda en `https://<tu-proyecto>.vercel.app` y el panel en `/admin`.

### Cambiar la contraseña del panel
Genera un hash nuevo con `npm run hash-password`, reemplaza `ADMIN_PASSWORD_HASH` en Vercel y haz **Redeploy**.

### Cerrar todas las sesiones abiertas
Cambia `SESSION_SECRET` y haz **Redeploy**.

## Seguridad
- La contraseña se guarda solo como hash bcrypt y nunca en el código.
- La sesión va en una cookie `HttpOnly`, `Secure` y `SameSite=Strict` que dura 7 días.
- Tras 5 intentos fallidos de login, ese acceso queda bloqueado 15 minutos.
- Las peticiones que modifican datos verifican que vengan del mismo sitio. Todos los campos se validan en el servidor.
- Las fotos se validan por su contenido real (JPG, PNG o WebP) y pueden pesar hasta 4 MB. El navegador las reduce antes de subirlas.
- Hay cabeceras de seguridad y una Content-Security-Policy en `vercel.json`.

## Pendiente
- Pedirle a Dani el logo en alta resolución y reemplazar `img/logo.png`.
- Poner los precios reales desde el panel.
- Confirmar qué días abre. Por defecto: lunes a sábado, de 9:00 a.m. a 5:00 p.m.
