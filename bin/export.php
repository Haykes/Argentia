<?php

declare(strict_types=1);

use App\Kernel;
use Symfony\Component\Filesystem\Filesystem;
use Symfony\Component\HttpFoundation\Request;

$root = dirname(__DIR__);
require $root.'/vendor/autoload.php';

$kernel = new Kernel('prod', false);
$request = Request::create('/');
$response = $kernel->handle($request);
$kernel->terminate($request, $response);

$html = $response->getContent();
if (!$response->isOk() || false === $html || !str_contains($html, 'data-screen=')) {
    throw new RuntimeException('La page générée est incomplète.');
}

// Only the generated page and its public resources belong in the static build.
$fs = new Filesystem();
$fs->mkdir($root.'/dist');
$fs->mirror($root.'/public/assets', $root.'/dist/assets', null, ['override' => true, 'delete' => true]);
$fs->dumpFile($root.'/dist/index.html', $html);
$fs->dumpFile($root.'/dist/.nojekyll', '');
