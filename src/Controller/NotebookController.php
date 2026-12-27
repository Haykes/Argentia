<?php

declare(strict_types=1);

namespace App\Controller;

use App\Catalog\ScreenCatalog;
use Symfony\Component\HttpFoundation\Response;
use Twig\Environment;

final class NotebookController
{
    public function __invoke(ScreenCatalog $catalog, Environment $twig): Response
    {
        $screens = $catalog->screens();
        $areas = [];
        foreach ($screens as $screen) {
            $areas[$screen['area']][] = $screen;
        }

        return new Response($twig->render('notebook.html.twig', [
            'screens' => $screens,
            'areas' => $areas,
        ]));
    }
}
