<?php

declare(strict_types=1);

namespace ConsentBanner;

use YOOtheme\Builder;
use YOOtheme\Path;

// Loaded by YOOtheme inside WordPress or Joomla only.
if (!defined('ABSPATH')) {
    defined('_JEXEC') || exit;
}

return [
    'events' => [
        // Before YOOtheme sends its locales to the editor (priority -20).
        'customizer.init' => [Translations::class => ['@handle', -10]],
        // Innermost: YOOtheme has already checked the route and the user's rights.
        'app.request' => [StartingLayouts::class => ['@handle', -10]],
    ],

    'extend' => [
        Builder::class => static function (Builder $builder): void {
            $builder->addTypePath(Path::get('./elements/*/element.php', __DIR__));
        },
    ],
];
