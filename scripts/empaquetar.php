<?php
// Arma el ZIP para subir a htdocs de InfinityFree, solo con lo necesario.
// Uso:  php -d extension=zip scripts/empaquetar.php
// Resultado: publicar/nails-by-dani.zip (se extrae directamente dentro de htdocs)
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit;
}

$root = dirname(__DIR__);
$config = $root . '/data/config.php';

if (!is_file($config)) {
    fwrite(STDERR, "Falta data/config.php. Crea primero el usuario del panel:  php scripts/crear-admin.php\n");
    exit(1);
}
// Refuse to ship the local test password.
$cfg = require $config;
$envFile = $root . '/.env.local';
if (is_file($envFile) && preg_match('/Contraseña de prueba:\s*(\S+)/u', (string) file_get_contents($envFile), $m)
    && password_verify($m[1], $cfg['hash'] ?? '')) {
    fwrite(STDERR, "data/config.php todavía tiene la contraseña de PRUEBA. Ejecuta  php scripts/crear-admin.php  con la contraseña real de Dani.\n");
    exit(1);
}
if (!class_exists('ZipArchive')) {
    fwrite(STDERR, "Falta la extensión zip. Ejecuta:  php -d extension=zip scripts/empaquetar.php\n");
    exit(1);
}

$include = [
    '.htaccess', 'index.html',
    'admin', 'api', 'css', 'js', 'fonts', 'img', 'includes',
    'data/.htaccess', 'data/seed.json', 'data/config.php',
    'uploads/.htaccess',
];

$outDir = $root . '/publicar';
if (!is_dir($outDir)) mkdir($outDir);
$zipPath = $outDir . '/nails-by-dani.zip';
if (is_file($zipPath)) unlink($zipPath);

$zip = new ZipArchive();
if ($zip->open($zipPath, ZipArchive::CREATE) !== true) {
    fwrite(STDERR, "No se pudo crear $zipPath\n");
    exit(1);
}

$count = 0;
foreach ($include as $item) {
    $path = $root . '/' . $item;
    if (is_file($path)) {
        $zip->addFile($path, $item);
        $count++;
        continue;
    }
    $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($path, FilesystemIterator::SKIP_DOTS));
    foreach ($it as $file) {
        $rel = $item . '/' . str_replace('\\', '/', substr($file->getPathname(), strlen($path) + 1));
        $zip->addFile($file->getPathname(), $rel);
        $count++;
    }
}
$zip->close();

printf("Listo: publicar/nails-by-dani.zip (%d archivos, %.1f MB)\n", $count, filesize($zipPath) / 1048576);
echo "Súbelo a htdocs con el File Manager de InfinityFree y extráelo ahí mismo.\n";
