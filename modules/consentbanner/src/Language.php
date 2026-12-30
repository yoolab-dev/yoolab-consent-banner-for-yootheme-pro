<?php

declare(strict_types=1);

namespace ConsentBanner;

/** Finds the JSON file of a locale: the exact one, else another region of the same language (pt_PT uses pt_BR). */
final class Language
{
    /** @return ?string null: no translation, use the English texts */
    public static function file(string $folder, string $locale): ?string
    {
        if (preg_match('/^([a-z]{2,3})(?:[_-][A-Za-z]+)*$/', $locale, $match) !== 1) {
            return null;
        }

        $folder = dirname(__DIR__) . "/{$folder}/";
        $exact = $folder . str_replace('-', '_', $locale) . '.json';

        return is_file($exact) ? $exact : (glob("{$folder}{$match[1]}_*.json") ?: [null])[0];
    }
}
