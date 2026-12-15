<?php

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$base = dirname(__DIR__) . '/data/rooms';

if (!is_dir($base)) {
    mkdir($base, 0775, true);
}

function out($data, $status = 200) {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}

function clean_code($v) {
    return strtolower(preg_replace('/[^a-z0-9]/i', '', (string)$v));
}

function code_format($v) {
    $v = clean_code($v);

    return strlen($v) === 10
        ? substr($v, 0, 3) . '-' . substr($v, 3, 4) . '-' . substr($v, 7, 3)
        : $v;
}

$action = $_GET['action'] ?? $_POST['action'] ?? '';

$raw = file_get_contents('php://input');
$body = json_decode($raw, true) ?: [];

// CREATE ROOM
if ($action === 'create') {

    do {
        $code = '';
        $chars = 'abcdefghijklmnopqrstuvwxyz0123456789';

        for ($i = 0; $i < 10; $i++) {
            $code .= $chars[random_int(0, strlen($chars) - 1)];
        }

        $path = "$base/$code.json";

    } while (file_exists($path));

    $room = [
        'code' => code_format($code),
        'createdAt' => time(),
        'participants' => [],
        'signals' => [],
        'events' => [],
        'nextEventId' => 1
    ];

    file_put_contents(
        $path,
        json_encode($room, JSON_PRETTY_PRINT),
        LOCK_EX
    );

    $url = 'room.php?code=' . urlencode($room['code']);

    out([
        'ok' => true,
        'code' => $room['code'],
        'url' => $url
    ]);
}

// VALIDATE ROOM
if ($action === 'validate') {

    $code = clean_code($_GET['code'] ?? $body['code'] ?? '');

    if (strlen($code) !== 10) {
        out([
            'ok' => false,
            'error' => 'Invalid meeting code'
        ], 400);
    }

    $path = "$base/$code.json";

    if (!file_exists($path)) {

        $room = [
            'code' => code_format($code),
            'createdAt' => time(),
            'participants' => [],
            'signals' => [],
            'events' => [],
            'nextEventId' => 1
        ];

        file_put_contents(
            $path,
            json_encode($room, JSON_PRETTY_PRINT),
            LOCK_EX
        );
    }

    out([
        'ok' => true,
        'code' => code_format($code),
        'url' => 'room.php?code=' . urlencode(code_format($code))
    ]);
}

out([
    'ok' => false,
    'error' => 'Unknown action'
], 400);

?>