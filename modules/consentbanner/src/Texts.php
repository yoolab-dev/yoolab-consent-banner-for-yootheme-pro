<?php

declare(strict_types=1);

namespace ConsentBanner;

/** The texts visitors read when a field is left empty, in the language of the page. Editor labels: see Translations. */
final class Texts
{
    /** @var array<string, array<mixed>> */
    private static array $loaded = [];

    public static function get(string $text, string $locale): string
    {
        $translation = (self::$loaded[$locale] ??= self::load($locale))[$text] ?? null;

        return is_string($translation) && $translation !== '' ? $translation : $text;
    }

    /** @return array<mixed> */
    private static function load(string $locale): array
    {
        $file = Language::file('texts', $locale);
        $texts = $file !== null ? json_decode((string) file_get_contents($file), true) : null;

        return is_array($texts) ? $texts : [];
    }
}
