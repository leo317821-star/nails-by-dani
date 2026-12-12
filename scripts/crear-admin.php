<?php
// Crea o cambia el usuario y la contraseña del panel /admin.
// Uso (en tu computadora, antes de subir los archivos):  php scripts/crear-admin.php
// Genera data/config.php con la contraseña cifrada (nunca se guarda en texto).
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}

function ask(string $label): string
{
    echo $label;
    return trim((string) fgets(STDIN));
}

$user = $argv[1] ?? ask('Usuario del panel (ej.: dani): ');
$pass = $argv[2] ?? ask('Contraseña (mínimo 10 caracteres): ');

if (!preg_match('/^[A-Za-z0-9._-]{3,40}$/', $user)) {
    fwrite(STDERR, "El usuario debe tener de 3 a 40 letras, números, puntos o guiones.\n");
    exit(1);
}
if (strlen($pass) < 10) {
    fwrite(STDERR, "La contraseña debe tener al menos 10 caracteres.\n");
    exit(1);
}

$config = ['user' => $user, 'hash' => password_hash($pass, PASSWORD_DEFAULT)];
$file = dirname(__DIR__) . '/data/config.php';
file_put_contents($file, "<?php\n// Generado por scripts/crear-admin.php. No compartir.\nreturn " . var_export($config, true) . ";\n");
echo "Listo: se guardó data/config.php para el usuario «{$user}».\n";
echo "Súbelo al hosting dentro de la carpeta data/ (htdocs/data/config.php).\n";
