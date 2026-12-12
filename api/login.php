<?php
// POST /api/login: inicia sesión del panel.
require __DIR__ . '/../includes/bootstrap.php';

allow(['POST']);
require_same_origin();
if (get_failures() >= MAX_LOGIN_FAILS) fail(429, 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.');

$body = read_json(2000);
$user = is_string($body['user'] ?? null) ? trim($body['user']) : '';
$password = is_string($body['password'] ?? null) ? $body['password'] : '';
if ($user === '' || $password === '') fail(400, 'Escribe usuario y contraseña.');

$config = admin_config();
$passOk = password_verify($password, $config['hash']); // always run, even if the user is wrong
$userOk = hash_equals(hash('sha256', $config['user']), hash('sha256', $user));
if (!$userOk || !$passOk) {
    $left = MAX_LOGIN_FAILS - add_failure();
    fail(401, $left > 0 ? "Usuario o contraseña incorrectos. Te quedan $left intentos." : 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.');
}

clear_failures();
start_session();
session_regenerate_id(true);
$_SESSION['admin'] = $config['user'];
$_SESSION['expires'] = time() + SESSION_SECONDS;
send(200, ['ok' => true]);
