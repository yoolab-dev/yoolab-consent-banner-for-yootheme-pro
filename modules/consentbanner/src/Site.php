<?php

declare(strict_types=1);

namespace ConsentBanner;

use YOOtheme\Config;
use YOOtheme\Metadata;

use function YOOtheme\app;

/** What the element needs to know about the site it runs on. */
final class Site
{
    /** @var ?\Closure(): string set by the CMS module */
    private static ?\Closure $policyFallback = null;

    /** @param \Closure(): string $address where the CMS itself keeps the privacy policy */
    public static function policyFallback(\Closure $address): void
    {
        self::$policyFallback = $address;
    }

    public static function locale(): string
    {
        return self::config('locale.code');
    }

    /** "Privacy Policy Link" of YOOtheme's Consent Manager, else the page chosen in the CMS (as YOOtheme does). */
    public static function policy(): string
    {
        $link = self::config('~theme.consent.privacy_policy_link');

        return $link !== '' ? $link : (self::$policyFallback !== null ? (self::$policyFallback)() : '');
    }

    public static function isEditor(): bool
    {
        return (bool) app(Config::class)->get('app.isCustomizer');
    }

    /** Off means YOOtheme shows no banner at all, so ours stays closed too. */
    public static function consentIsOn(): bool
    {
        return !in_array(self::config('~theme.consent.type'), ['', 'none'], true);
    }

    /** Not in the editor: there the popup opens with its own Preview button. */
    public static function addScript(): void
    {
        if (self::isEditor()) {
            return;
        }
        $file = dirname(__DIR__) . '/assets/banner.js';
        // Neither a module nor deferred: it must be ready before YOOtheme's and Builder Popups' modules start.
        app(Metadata::class)->set('script:yoolab-consent-banner', ['src' => $file, 'version' => is_readable($file) ? (string) hash_file('crc32b', $file) : '0']);
    }

    private static function config(string $key): string
    {
        $value = app(Config::class)->get($key);

        return is_string($value) ? trim($value) : '';
    }
}
