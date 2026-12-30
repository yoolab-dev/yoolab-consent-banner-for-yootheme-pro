<?php

declare(strict_types=1);

namespace ConsentBanner\Wordpress;

use ConsentBanner\Site;

defined('ABSPATH') || exit;

Site::policyFallback(static fn(): string => get_privacy_policy_url());

return [
    'actions' => ['admin_notices' => [Notices::class => 'show']],
];
