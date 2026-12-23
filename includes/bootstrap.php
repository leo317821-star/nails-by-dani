<?php
// Nails by Dani: utilidades compartidas por la API (respuestas, sesión, datos, validación).
declare(strict_types=1);

define('ROOT_DIR', dirname(__DIR__));
define('DATA_DIR', ROOT_DIR . '/data');
define('UPLOAD_DIR', ROOT_DIR . '/uploads');
define('SESSION_SECONDS', 7 * 24 * 60 * 60);
define('MAX_LOGIN_FAILS', 5);
define('LOCK_SECONDS', 15 * 60);

ini_set('display_errors', '0');
header('X-Content-Type-Options: nosniff');

// ---------- Responses ----------

function send(int $status, $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    if (!headers_sent() && !in_array('Cache-Control', array_map(fn($h) => explode(':', $h)[0], headers_list()), true)) {
        header('Cache-Control: no-store');
    }
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(int $status, string $message): void
{
    send($status, ['error' => $message]);
}

set_exception_handler(function (Throwable $e) {
    error_log('[nails-by-dani] ' . $e->getMessage());
    fail(500, 'Error interno del servidor.');
});

function allow(array $methods): void
{
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', $methods, true)) fail(405, 'Método no permitido.');
}

function read_raw(int $limit): string
{
    $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($length > $limit) fail(413, 'El archivo es demasiado grande.');
    $data = file_get_contents('php://input', false, null, 0, $limit + 1);
    if ($data === false) fail(400, 'No se pudo leer la solicitud.');
    if (strlen($data) > $limit) fail(413, 'El archivo es demasiado grande.');
    return $data;
}

function read_json(int $limit = 200000): array
{
    $raw = read_raw($limit);
    $data = json_decode($raw === '' ? '{}' : $raw, true);
    if (!is_array($data)) fail(400, 'JSON inválido.');
    return $data;
}

function client_ip(): string
{
    return $_SERVER['REMOTE_ADDR'] ?? 'unknown';
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
}

// Rejects state-changing requests that don't come from this same site.
function require_same_origin(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($origin === '' || $host === '') fail(403, 'Origen no permitido.');
    $parts = parse_url($origin);
    if (!$parts || empty($parts['host'])) fail(403, 'Origen no permitido.');
    $originHost = $parts['host'] . (isset($parts['port']) ? ':' . $parts['port'] : '');
    if (strcasecmp($originHost, $host) !== 0) fail(403, 'Origen no permitido.');
}

// ---------- Files ----------

function read_json_file(string $path, $default)
{
    if (!is_file($path)) return $default;
    $data = json_decode((string) file_get_contents($path), true);
    return is_array($data) ? $data : $default;
}

function write_json_file(string $path, array $data): void
{
    $tmp = $path . '.' . bin2hex(random_bytes(4)) . '.tmp';
    $json = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
    if (file_put_contents($tmp, $json, LOCK_EX) === false) throw new RuntimeException('No se pudo escribir ' . $path);
    if (!rename($tmp, $path)) {
        @unlink($tmp);
        throw new RuntimeException('No se pudo reemplazar ' . $path);
    }
}

// Runs $fn while holding an exclusive lock, so two saves never overwrite each other.
function with_lock(string $name, callable $fn)
{
    $handle = fopen(DATA_DIR . '/' . $name . '.lock', 'c');
    if (!$handle) throw new RuntimeException('No se pudo bloquear ' . $name);
    try {
        flock($handle, LOCK_EX);
        return $fn();
    } finally {
        flock($handle, LOCK_UN);
        fclose($handle);
    }
}

// ---------- Site data ----------

function get_site(): array
{
    $site = read_json_file(DATA_DIR . '/site.json', null);
    $site ??= read_json_file(DATA_DIR . '/seed.json', []);
    // Corrige también los números que ya se guardaron sin prefijo.
    if (isset($site['contact']['whatsapp'])) {
        $site['contact']['whatsapp'] = with_country_code((string) $site['contact']['whatsapp']);
    }
    return $site;
}

/** Los números cubanos tienen 8 dígitos: sin el 53 delante, wa.me y tel: no funcionan. */
function with_country_code(string $digits): string
{
    return strlen($digits) === 8 ? '53' . $digits : $digits;
}

function save_site(array $site): void
{
    write_json_file(DATA_DIR . '/site.json', $site);
}

// ---------- Auth ----------

function admin_config(): array
{
    $file = DATA_DIR . '/config.php';
    if (!is_file($file)) fail(500, 'Falta crear el usuario del panel (ver README: crear-admin).');
    $config = require $file;
    if (!is_array($config) || empty($config['user']) || empty($config['hash'])) fail(500, 'Configuración del panel inválida.');
    return $config;
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $dir = DATA_DIR . '/sessions';
    if (!is_dir($dir)) mkdir($dir, 0700, true);
    session_save_path($dir);
    ini_set('session.gc_maxlifetime', (string) SESSION_SECONDS);
    ini_set('session.use_strict_mode', '1');
    session_name('nbd_session');
    session_set_cookie_params([
        'lifetime' => SESSION_SECONDS,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_start();
}

function require_admin(): string
{
    start_session();
    $user = $_SESSION['admin'] ?? null;
    $expires = $_SESSION['expires'] ?? 0;
    if (!$user) fail(401, 'Sesión no iniciada.');
    if ($expires < time()) {
        $_SESSION = [];
        session_destroy();
        fail(401, 'Sesión expirada. Vuelve a iniciar sesión.');
    }
    return $user;
}

// ---------- Login attempts ----------

function attempts_key(): string
{
    return hash('sha256', client_ip());
}

function get_failures(): int
{
    $all = read_json_file(DATA_DIR . '/attempts.json', []);
    $entry = $all[attempts_key()] ?? null;
    if (!$entry || $entry['until'] < time()) return 0;
    return (int) $entry['count'];
}

function add_failure(): int
{
    return with_lock('attempts', function () {
        $path = DATA_DIR . '/attempts.json';
        $all = read_json_file($path, []);
        $now = time();
        $all = array_filter($all, fn($e) => ($e['until'] ?? 0) >= $now); // drop expired entries
        $key = attempts_key();
        $entry = $all[$key] ?? ['count' => 0, 'until' => $now + LOCK_SECONDS];
        $entry['count']++;
        $all[$key] = $entry;
        write_json_file($path, $all);
        return $entry['count'];
    });
}

function clear_failures(): void
{
    with_lock('attempts', function () {
        $path = DATA_DIR . '/attempts.json';
        $all = read_json_file($path, []);
        unset($all[attempts_key()]);
        write_json_file($path, $all);
    });
}

// ---------- Validation ----------

const DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const CURRENCIES = ['CUP', 'USD', 'MLC', 'EUR'];

function bad(string $message): void
{
    fail(400, $message);
}

function clean_text($value, string $field, int $max, int $min = 0): string
{
    $v = is_string($value) ? trim((string) preg_replace('/\s+/u', ' ', $value)) : '';
    if (mb_strlen($v) < $min) bad("$field: es obligatorio.");
    if (mb_strlen($v) > $max) bad("$field: máximo $max caracteres.");
    return $v;
}

function clean_number($value, string $field, float $min, float $max, bool $integer = false)
{
    if ($value === null || $value === '') return null;
    if (!is_int($value) && !is_float($value) && !(is_string($value) && is_numeric($value))) bad("$field: debe ser un número.");
    $n = (float) $value;
    if ($integer && floor($n) != $n) bad("$field: debe ser un número entero.");
    if ($n < $min || $n > $max) bad("$field: debe estar entre " . (0 + $min) . " y " . (0 + $max) . ".");
    if ($integer) return (int) $n;
    $n = round($n, 2);
    return floor($n) == $n ? (int) $n : $n;
}

function new_id(): string
{
    return bin2hex(random_bytes(6));
}

function clean_time($value, string $label): string
{
    if (!is_string($value) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value)) bad("$label inválida.");
    return $value;
}

// Validates the editable part of the site (everything except the gallery).
function clean_site_input(array $input, array $current): array
{
    $business = [
        'name' => $current['business']['name'] ?? 'Nails by Dani',
        'tagline' => clean_text($input['business']['tagline'] ?? '', 'Eslogan', 140),
    ];

    $whatsapp = preg_replace('/\D/', '', (string) ($input['contact']['whatsapp'] ?? ''));
    if (strlen($whatsapp) < 8 || strlen($whatsapp) > 15) bad('WhatsApp: escribe el número con código de país (8 a 15 dígitos).');
    $instagram = ltrim(clean_text($input['contact']['instagram'] ?? '', 'Instagram', 30), '@');
    if ($instagram !== '' && !preg_match('/^[A-Za-z0-9._]+$/', $instagram)) bad('Instagram: solo letras, números, puntos y guiones bajos.');
    $contact = [
        'whatsapp' => with_country_code($whatsapp),
        'phoneDisplay' => clean_text($input['contact']['phoneDisplay'] ?? '', 'Teléfono', 30, 1),
        'instagram' => $instagram,
        'address' => clean_text($input['contact']['address'] ?? '', 'Dirección', 200, 1),
    ];

    $currency = $input['currency'] ?? '';
    if (!in_array($currency, CURRENCIES, true)) bad('Moneda no válida.');

    $hoursIn = $input['hours'] ?? null;
    if (!is_array($hoursIn) || count($hoursIn) !== 7) bad('Horario inválido.');
    $hours = [];
    foreach (DAYS as $i => $day) {
        $h = is_array($hoursIn[$i] ?? null) ? $hoursIn[$i] : [];
        $open = !empty($h['open']);
        $from = clean_time($h['from'] ?? '', "$day: hora de apertura");
        $to = clean_time($h['to'] ?? '', "$day: hora de cierre");
        if ($open && strcmp($to, $from) <= 0) bad("$day: la hora de cierre debe ser después de la apertura.");
        $hours[] = ['day' => $day, 'open' => $open, 'from' => $from, 'to' => $to];
    }

    $servicesIn = $input['services'] ?? null;
    if (!is_array($servicesIn)) bad('Servicios inválidos.');
    if (count($servicesIn) > 80) bad('Máximo 80 servicios.');
    $seen = [];
    $services = [];
    foreach (array_values($servicesIn) as $i => $s) {
        $label = 'Servicio ' . ($i + 1);
        $s = is_array($s) ? $s : [];
        $id = (is_string($s['id'] ?? null) && preg_match('/^[a-z0-9-]{1,40}$/i', $s['id'])) ? $s['id'] : new_id();
        if (isset($seen[$id])) $id = new_id();
        $seen[$id] = true;
        $services[] = [
            'id' => $id,
            'name' => clean_text($s['name'] ?? '', "$label — nombre", 80, 1),
            'price' => clean_number($s['price'] ?? null, "$label — precio", 0, 10000000),
            'duration' => clean_number($s['duration'] ?? null, "$label — duración", 1, 600, true),
        ];
    }

    return array_merge($current, compact('business', 'contact', 'currency', 'hours', 'services'));
}

function clean_alt($value): string
{
    return clean_text($value, 'Descripción de la foto', 140);
}

// Gallery changes from the panel: new order, descriptions and removals.
// Only photos that already exist can appear (new ones come in through /api/gallery).
function clean_gallery_input($input, array $current): array
{
    if ($input === null) return [$current, []];
    if (!is_array($input)) bad('Galería inválida.');
    $byId = [];
    foreach ($current as $g) $byId[$g['id']] = $g;
    $kept = [];
    $gallery = [];
    foreach ($input as $g) {
        $id = is_array($g) ? ($g['id'] ?? null) : null;
        if (!is_string($id) || !isset($byId[$id])) bad('Una de las fotos ya no existe. Recarga la página.');
        if (isset($kept[$id])) bad('Foto repetida en la galería.');
        $kept[$id] = true;
        $gallery[] = array_merge($byId[$id], ['alt' => clean_alt($g['alt'] ?? '')]);
    }
    $removed = array_values(array_filter($current, fn($g) => !isset($kept[$g['id']])));
    return [$gallery, $removed];
}

// Detects the real image type from the file's first bytes.
function sniff_image(string $data): ?array
{
    if (strncmp($data, "\xFF\xD8\xFF", 3) === 0) return ['ext' => 'jpg', 'type' => 'image/jpeg'];
    if (strncmp($data, "\x89PNG\r\n\x1A\n", 8) === 0) return ['ext' => 'png', 'type' => 'image/png'];
    if (substr($data, 0, 4) === 'RIFF' && substr($data, 8, 4) === 'WEBP') return ['ext' => 'webp', 'type' => 'image/webp'];
    return null;
}

// Uploaded photos live in /uploads with a random name; seed photos ship with the site.
function delete_photo_file(array $photo): void
{
    $file = $photo['file'] ?? '';
    if ($file === '' || basename($file) !== $file) return;
    $path = UPLOAD_DIR . '/' . $file;
    if (is_file($path)) @unlink($path);
}
