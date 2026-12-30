<?php

declare(strict_types=1);

// YOOtheme's settings for the checks: the Consent Manager and one script of each kind that needs a yes.
return static function (string $type): array {
    $script = static fn(string $name): string => "<script>window.labRan=(window.labRan||[]).concat('{$name}')</script>";
    $entry = static fn(string $name): array => ['type' => 'script-custom', 'service_title' => "Lab {$name}", 'service' => "lab-{$name}", 'category' => $name, 'body' => $script($name)];

    return [
        'version' => '5.0.60', // without it YOOtheme's updater rewrites the scripts
        'consent' => ['type' => $type, 'banner_layout' => 'card-bottom-right', 'privacy_policy_link' => '/lab-privacy'],
        'scripts' => [$entry('statistics'), $entry('marketing')],
    ];
};
