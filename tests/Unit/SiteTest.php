<?php

declare(strict_types=1);

use ConsentBanner\Site;
use YOOtheme\Config;
use YOOtheme\Metadata;

require_once __DIR__ . '/../doubles/yootheme.php';

/** @param array<string, mixed> $values */
function site(array $values = []): void
{
    $GLOBALS['yootheme_test'] = [];
    $config = new Config();
    $config->values = $values;
    $GLOBALS['yootheme_test'][Config::class] = $config;
}

beforeEach(fn() => site());

it('reads the language of the page', function (mixed $stored, string $locale) {
    site(['locale.code' => $stored]);

    expect(Site::locale())->toBe($locale);
})->with([['de_DE', 'de_DE'], [" pt-BR\n", 'pt-BR'], [null, ''], [['x'], '']]);

it('takes the policy from the Consent Manager, else from the CMS', function () {
    expect(Site::policy())->toBe(''); // no CMS module, no setting

    Site::policyFallback(static fn(): string => '/cms-policy');
    expect(Site::policy())->toBe('/cms-policy');

    site(['~theme.consent.privacy_policy_link' => ' /own-policy ']);
    expect(Site::policy())->toBe('/own-policy');

    site(['~theme.consent.privacy_policy_link' => '  ']);
    expect(Site::policy())->toBe('/cms-policy');
});

it('knows whether the Consent Manager is on', function (mixed $type, bool $on) {
    site(['~theme.consent.type' => $type]);

    expect(Site::consentIsOn())->toBe($on);
})->with([['optin', true], ['optout', true], ['none', false], ['', false], [null, false], [0, false]]);

it('knows the editor', function (mixed $value, bool $editor) {
    site(['app.isCustomizer' => $value]);

    expect(Site::isEditor())->toBe($editor);
})->with([[true, true], [1, true], [false, false], [null, false]]);

it('adds the script to a page, with a version that changes with the file, and not in the editor', function () {
    Site::addScript();
    $file = dirname(__DIR__, 2) . '/modules/consentbanner/assets/banner.js';

    // Neither "type" nor "defer": it must run before YOOtheme's and Builder Popups' modules.
    expect(YOOtheme\app(Metadata::class)->entries)->toBe(['script:yoolab-consent-banner' => ['src' => $file, 'version' => hash_file('crc32b', $file)]]);

    site(['app.isCustomizer' => true]);
    Site::addScript();
    expect(YOOtheme\app(Metadata::class)->entries)->toBe([]);
});
