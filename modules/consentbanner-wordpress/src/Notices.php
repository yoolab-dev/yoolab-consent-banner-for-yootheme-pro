<?php

declare(strict_types=1);

namespace ConsentBanner\Wordpress;

/** Says on the plugins screen that Builder Popups is missing: without it there is no popup to turn into a banner. */
final class Notices
{
    public static function show(): void
    {
        if (class_exists(\YoolabPopups\PopupSettings::class) || !current_user_can('activate_plugins') || get_current_screen()?->id !== 'plugins') {
            return;
        }

        printf(
            '<div class="notice notice-warning"><p>%s</p></div>',
            esc_html__('Yoolab Consent Banner needs the plugin Yoolab Builder Popups for YOOtheme Pro. Until it is active, visitors see YOOtheme Pro\'s own cookie banner.', 'yoolab-consent-banner-for-yootheme-pro'),
        );
    }
}
