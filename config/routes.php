<?php

declare(strict_types=1);

use App\Controller\NotebookController;
use Symfony\Component\Routing\Loader\Configurator\RoutingConfigurator;

return static function (RoutingConfigurator $routes): void {
    $routes->add('notebook', '/')->controller(NotebookController::class)->methods(['GET']);
};
