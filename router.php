<?php
// Solo para pruebas locales:  php -d extension=gd -S localhost:8000 router.php
// Imita las reglas de .htaccess (el servidor integrado de PHP no las lee).
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/');

if (preg_match('#^/(data|includes|scripts|capturas|\.local-data)(/|$)#', $path)
    || preg_match('#/\.#', $path) || in_array($path, ['/router.php', '/README.md'], true)
    || preg_match('#^/uploads/.*\.(php\d?|phtml|phar)$#i', $path)) {
    http_response_code(403);
    echo 'Prohibido';
    return true;
}
if ($path === '/admin') {
    header('Location: /admin/', true, 301);
    return true;
}
if (preg_match('#^/api/([a-z-]+)$#', $path, $m)) {
    $file = __DIR__ . '/api/' . $m[1] . '.php';
    if (is_file($file)) {
        require $file;
        return true;
    }
    http_response_code(404);
    return true;
}
if (str_ends_with($path, '.woff2')) {
    header('Content-Type: font/woff2');
    readfile(__DIR__ . $path);
    return true;
}
return false; // archivos estáticos
