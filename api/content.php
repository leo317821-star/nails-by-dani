<?php
// GET /api/content: datos públicos del sitio.
require __DIR__ . '/../includes/bootstrap.php';

allow(['GET']);
header('Cache-Control: public, max-age=15');
send(200, get_site());
