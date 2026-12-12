<?php
// POST /api/logout: cierra la sesión.
require __DIR__ . '/../includes/bootstrap.php';

allow(['POST']);
require_same_origin();
start_session();
$_SESSION = [];
session_destroy();
$p = session_get_cookie_params();
setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Strict']);
send(200, ['ok' => true]);
