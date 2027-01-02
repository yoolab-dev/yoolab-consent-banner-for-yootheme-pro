<?php

declare(strict_types=1);

use ConsentBanner\Language;
use ConsentBanner\StartingLayouts;
use ConsentBanner\Texts;

// YOOtheme's own vocabulary: it translates these words itself, or leaves them in English in its own elements.
const YOOTHEME = ['None', 'Style', 'Settings', 'General', 'Content', 'Button', 'Buttons', 'Default', 'Primary', 'Secondary', 'Text', 'Size', 'Small', 'Large'];

const LOCALES = ['de_DE', 'es_ES', 'fr_FR', 'pt_BR'];

/** @return array<string, string> */
function translated(string $folder, string $locale): array
{
    return json_decode((string) file_get_contents(dirname(__DIR__, 2) . "/modules/consentbanner/{$folder}/{$locale}.json"), true, flags: JSON_THROW_ON_ERROR);
}

it('picks the language file', function (string $locale, ?string $expected) {
    $file = Language::file('texts', $locale);

    expect($file === null ? null : basename($file))->toBe($expected);
})->with([
    ['pt_BR', 'pt_BR.json'],
    ['pt-BR', 'pt_BR.json'],
    ['pt_PT', 'pt_BR.json'],
    ['de_DE_formal', 'de_DE.json'],
    ['de-AT', 'de_DE.json'],
    ['es_MX', 'es_ES.json'],
    ['fr', 'fr_FR.json'],
    ['en_US', null],
    ['nl_NL', null],
    ['../de', null],
    ['', null],
]);

it('translates every editor label in every language', function (string $locale) {
    $translations = translated('languages', $locale);
    $texts = array_values(array_diff(editorTexts(), YOOTHEME));

    expect(array_keys($translations))->toEqualCanonicalizing($texts)
        ->and(array_filter($translations))->toHaveCount(count($texts));
})->with(LOCALES);

it('translates every text for visitors in every language', function (string $locale) {
    // Each text the code asks for: Texts::get() and $t() calls, the default texts of the buttons, preset names and editor hints.
    $source = '';
    foreach (['src/Buttons.php', 'src/StartingLayouts.php', 'elements/consentbanner_buttons/templates/template.php'] as $file) {
        $source .= file_get_contents(dirname(__DIR__, 2) . "/modules/consentbanner/{$file}");
    }
    $translations = translated('texts', $locale);
    preg_match_all('/\'([A-Z][a-zA-Z]+[ :][^\'{%]+|Accept|Reject)\'/', $source, $found);

    expect(array_values(array_unique($found[1])))->toEqualCanonicalizing(array_keys($translations))
        ->and(array_filter($translations))->toHaveCount(count($translations));
})->with(LOCALES);

it('answers in the language of the page, else in English', function () {
    expect(Texts::get('Reject', 'de_DE'))->toBe('Ablehnen')
        ->and(Texts::get('Reject', 'pt-BR'))->toBe('Recusar')
        ->and(Texts::get('Reject', 'nl_NL'))->toBe('Reject')
        ->and(StartingLayouts::all('fr_FR')['consentbanner-bar']['name'])->toBe('Bandeau de cookies : barre');
});

it('takes the exact language before another region of it', function () {
    // A language of this process alone: the runs of the mutation test use one folder at the same time.
    $language = 'q' . chr(97 + intdiv(getmypid(), 26) % 26) . chr(97 + getmypid() % 26);
    $files = array_map(static fn(string $region): string => dirname(__DIR__, 2) . "/modules/consentbanner/texts/{$language}_{$region}.json", ['AA', 'ZZ']);
    array_map(file_put_contents(...), $files, ['{"Reject":"other region","Accept":""}', '{"Reject":"exact"}']);
    try {
        expect(Language::file('texts', "{$language}-ZZ"))->toBe($files[1])
            ->and(Language::file('texts', "{$language}_BB"))->toBe($files[0]) // the first of the alphabet
            ->and(Texts::get('Reject', "{$language}_AA"))->toBe('other region')
            ->and(Texts::get('Accept', "{$language}_AA"))->toBe('Accept'); // an empty translation is none
        file_put_contents($files[0], '{"Reject":"changed"}');
        expect(Texts::get('Reject', "{$language}_AA"))->toBe('other region'); // the file is read once per request
    } finally {
        array_map(unlink(...), $files);
    }
});

it('stays English when a language file is damaged', function (string $region, string $content) {
    // A language of this process alone: the runs of the mutation test use one folder at the same time.
    $locale = 'q' . chr(97 + intdiv(getmypid(), 26) % 26) . chr(97 + getmypid() % 26) . "_{$region}";
    $file = dirname(__DIR__, 2) . "/modules/consentbanner/texts/{$locale}.json";
    file_put_contents($file, $content);
    try {
        expect(Texts::get('Reject', $locale))->toBe('Reject');
    } finally {
        unlink($file);
    }
})->with(['empty' => ['CA', ''], 'cut short' => ['CB', '{"Reject": "x'], 'no map' => ['CC', '7'], 'not a text' => ['CD', '{"Reject": ["x"]}'], 'no translation' => ['CE', '{"Reject": ""}']]);
