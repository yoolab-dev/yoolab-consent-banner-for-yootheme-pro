<?php

declare(strict_types=1);

// PSR-4 autoloader for the plugin's own classes: the packages have no third-party code, so this replaces Composer's vendor/.
spl_autoload_register(static function (string $class): void {
    // Longest prefix first: ConsentBanner\ also matches the other one.
    $folders = [
        'ConsentBanner\\Wordpress\\' => __DIR__ . '/modules/consentbanner-wordpress/src/',
        'ConsentBanner\\' => __DIR__ . '/modules/consentbanner/src/',
    ];

    foreach ($folders as $prefix => $folder) {
        if (str_starts_with($class, $prefix)) {
            $file = $folder . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
            if (is_file($file)) {
                require $file;
            }

            return;
        }
    }
});
