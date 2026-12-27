<?php

declare(strict_types=1);

use App\Catalog\ScreenCatalog;
use App\Controller\NotebookController;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;

return static function (ContainerConfigurator $container): void {
    $services = $container->services()->defaults()->autowire()->autoconfigure();
    $services->set(ScreenCatalog::class)->arg('$filename', '%kernel.project_dir%/data/screens.fr.json');
    $services->set(NotebookController::class)->tag('controller.service_arguments');
};
