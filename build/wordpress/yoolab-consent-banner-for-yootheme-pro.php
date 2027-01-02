<?php
/**
 * Plugin Name: Yoolab Consent Banner for YOOtheme Pro
 * Plugin URI: https://github.com/yoolab-dev/yoolab-consent-banner-for-yootheme-pro
 * Description: Your cookie banner, designed in YOOtheme Pro's builder as a popup. Needs Yoolab Builder Popups; YOOtheme's Consent Manager stays in charge. Not affiliated with YOOtheme GmbH.
 * Version: {{VERSION}}
 * Author: Yoolab
 * Author URI: https://yoolab.dev
 * License: MIT
 * License URI: https://opensource.org/license/mit
 * Text Domain: yoolab-consent-banner-for-yootheme-pro
 * Domain Path: /languages
 * Requires at least: 7.2
 * Requires PHP: 8.4
 * Update URI: https://github.com/yoolab-dev/yoolab-consent-banner-for-yootheme-pro
 */

defined('ABSPATH') || exit();

// WordPress reads the .mo file of the exact language only: German (formal), Mexican Spanish and the like get ours.
add_filter('load_textdomain_mofile', static function ($file, $domain) {
    if ($domain !== 'yoolab-consent-banner-for-yootheme-pro' || !is_string($file) || is_file($file) || preg_match('/-(de|es|pt)_\w+\.mo$/D', $file, $language) !== 1) {
        return $file;
    }

    return __DIR__ . '/languages/yoolab-consent-banner-for-yootheme-pro-' . ['de' => 'de_DE', 'es' => 'es_ES', 'pt' => 'pt_BR'][$language[1]] . '.mo';
}, 10, 2);

// First and on its own, so a release that breaks can still be replaced from the dashboard. Not in a WordPress.org build.
if (is_file(__DIR__ . '/modules/consentbanner-wordpress/src/Updates.php')) {
    require_once __DIR__ . '/modules/consentbanner-wordpress/src/Updates.php';
    (new \ConsentBanner\Wordpress\Updates(
        plugin_basename(__FILE__),
        'https://github.com/yoolab-dev/yoolab-consent-banner-for-yootheme-pro',
        'yoolab-consent-banner-for-yootheme-pro',
        'Yoolab Consent Banner for YOOtheme Pro',
    ))->register();
}

// Based on the YOOtheme Starter Plugin entry file (MIT, see NOTICE).
add_action('after_setup_theme', function () {
    // YOOtheme Pro is not the active theme: stay inert, tell administrators why.
    if (!class_exists(\YOOtheme\Application::class, false)) {
        add_action('admin_notices', function () {
            if (current_user_can('activate_plugins')) {
                printf(
                    '<div class="notice notice-warning"><p>%s</p></div>',
                    esc_html__('Yoolab Consent Banner for YOOtheme Pro does nothing: YOOtheme Pro is not the active theme.', 'yoolab-consent-banner-for-yootheme-pro'),
                );
            }
        });

        return;
    }

    try {
        foreach (['/autoload.php', '/modules/consentbanner/bootstrap.php', '/modules/consentbanner-wordpress/bootstrap.php'] as $file) {
            // Requiring a missing file ends the request; no catch would see it.
            is_file(__DIR__ . $file) || throw new \RuntimeException('Missing file: ' . $file);
        }
        require_once __DIR__ . '/autoload.php';
        class_exists(\ConsentBanner\Guard::class) || throw new \RuntimeException('Missing file: Guard.php');

        \YOOtheme\Application::getInstance()->load(__DIR__ . '/modules/{consentbanner,consentbanner-wordpress}/bootstrap.php');
    } catch (\Throwable $e) {
        // A damaged installation: the site goes on without the plugin. No class of ours can be relied on here.
        error_log('consentbanner ' . json_encode(['event' => 'failed', 'level' => 'error', 'where' => 'boot', 'error' => $e::class, 'message' => $e->getMessage(), 'at' => basename($e->getFile()) . ':' . $e->getLine()], JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE));
        add_action('admin_notices', function () {
            if (current_user_can('activate_plugins')) {
                printf(
                    '<div class="notice notice-error"><p>%s</p></div>',
                    esc_html__('Yoolab Consent Banner could not start, so visitors see YOOtheme Pro\'s own cookie banner. The PHP error log has the reason; installing the plugin again usually repairs it.', 'yoolab-consent-banner-for-yootheme-pro'),
                );
            }
        });
    }
}, 20);
