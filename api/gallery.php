<?php
// POST /api/gallery?alt=...  cuerpo = imagen (application/octet-stream): agrega una foto (requiere sesión).
// El orden, las descripciones y las fotos eliminadas se guardan con PUT /api/site («Guardar cambios»).
require __DIR__ . '/../includes/bootstrap.php';

const MAX_BYTES = 4 * 1024 * 1024;
const MAX_PHOTOS = 60;
const MAX_SIDE = 1600;

allow(['POST']);
require_admin();
require_same_origin();

$alt = clean_alt($_GET['alt'] ?? '');
$data = read_raw(MAX_BYTES);
$kind = sniff_image($data);
if (!$kind) fail(400, 'Solo se aceptan imágenes JPG, PNG o WebP.');

// Re-encode with GD when available: drops metadata and anything that isn't image data.
$ext = $kind['ext'];
if (function_exists('imagecreatefromstring')) {
    $img = @imagecreatefromstring($data);
    if (!$img) fail(400, 'La imagen está dañada o no se puede leer.');
    $w = imagesx($img);
    $h = imagesy($img);
    $scale = min(1, MAX_SIDE / max($w, $h));
    if ($scale < 1) {
        $resized = imagescale($img, (int) round($w * $scale), (int) round($h * $scale));
        imagedestroy($img);
        $img = $resized;
    }
    ob_start();
    imagejpeg($img, null, 85);
    $data = (string) ob_get_clean();
    imagedestroy($img);
    $ext = 'jpg';
}

// Dimensions let the public page reserve space before the photo loads.
$size = @getimagesizefromstring($data);

if (!is_dir(UPLOAD_DIR)) mkdir(UPLOAD_DIR, 0755, true);
$file = time() . '-' . bin2hex(random_bytes(6)) . '.' . $ext;
if (file_put_contents(UPLOAD_DIR . '/' . $file, $data) === false) fail(500, 'No se pudo guardar la foto.');

$photo = ['id' => new_id(), 'url' => '/uploads/' . $file, 'alt' => $alt, 'file' => $file];
if ($size) {
    $photo['width'] = $size[0];
    $photo['height'] = $size[1];
}
$ok = with_lock('site', function () use ($photo) {
    $site = get_site();
    $site['gallery'] = $site['gallery'] ?? [];
    if (count($site['gallery']) >= MAX_PHOTOS) return false;
    $site['gallery'][] = $photo;
    save_site($site);
    return true;
});
if (!$ok) {
    @unlink(UPLOAD_DIR . '/' . $file);
    fail(400, 'Máximo ' . MAX_PHOTOS . ' fotos.');
}
send(201, ['photo' => $photo]);
