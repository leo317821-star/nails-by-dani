<?php
// GET /api/site: datos actuales para el panel (requiere sesión).
// PUT /api/site: guarda en una sola petición servicios, horario, contacto, moneda
//                y los cambios de la galería: orden, descripciones y fotos eliminadas (requiere sesión).
require __DIR__ . '/../includes/bootstrap.php';

allow(['GET', 'PUT']);
require_admin();
if ($_SERVER['REQUEST_METHOD'] === 'GET') send(200, get_site());

require_same_origin();
$input = read_json();
[$next, $removed] = with_lock('site', function () use ($input) {
    $current = get_site();
    $next = clean_site_input($input, $current);
    [$gallery, $removed] = clean_gallery_input($input['gallery'] ?? null, $current['gallery'] ?? []);
    $next['gallery'] = $gallery;
    save_site($next);
    return [$next, $removed];
});

// Delete removed photo files only after the new data is saved.
foreach ($removed as $photo) delete_photo_file($photo);
send(200, $next);
