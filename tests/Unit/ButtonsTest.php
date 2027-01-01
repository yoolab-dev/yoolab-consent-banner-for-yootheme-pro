<?php

declare(strict_types=1);

use ConsentBanner\Buttons;

it('always offers accept and reject, with the same weight by default', function () {
    $html = Buttons::html([], 'en_US', '');

    expect($html)->toContain('class="el-accept uk-button uk-button-default" data-consent-button="accept" data-popups-close>Accept<')
        ->toContain('class="el-reject uk-button uk-button-default" data-consent-button="reject" data-popups-close>Reject<')
        ->not->toContain('data-consent-button="settings"')
        ->not->toContain('data-consentbanner-policy');
});

it('shows settings and policy when asked', function () {
    $html = Buttons::html(['show_settings' => true, 'show_policy' => true], 'de_DE', '/datenschutz?a=1&b=2');

    expect($html)->toContain('data-consent-button="settings" data-popups-close>Einstellungen verwalten<')
        ->toContain('href="/datenschutz?a=1&amp;b=2" data-consentbanner-policy>Datenschutzerklärung<');
});

it('has no policy link without an address', function () {
    expect(Buttons::html(['show_policy' => true], 'en_US', ''))->not->toContain('<a ');
});

it('escapes the texts and ignores unknown values', function () {
    $html = Buttons::html([
        'accept_text' => '<img src=x onerror=alert(1)>', 'reject_text' => "  \n", 'accept_style' => '" onclick="x', 'reject_style' => ['a'],
        'button_size' => 'huge"', 'text_align' => 'evil"', 'show_policy' => true, 'policy_text' => ['x'],
    ], 'en_US', '"><script>');

    expect($html)->not->toContain('<img')->not->toContain('<script')->not->toContain('onclick')->not->toContain('huge')->not->toContain('evil')
        ->toContain('&lt;img')->toContain('data-popups-close>Reject<')->toContain('>Privacy policy<');
});

it('sizes, stacks and aligns', function () {
    expect(Buttons::html(['button_size' => 'small', 'arrangement' => 'stacked', 'accept_style' => 'primary', 'reject_style' => 'text'], 'en_US', ''))
        ->toContain('uk-button-primary uk-button-small uk-width-1-1"')
        ->toContain('uk-button-text"')
        ->toContain('uk-child-width-1-1');
    expect(Buttons::html(['text_align' => 'center'], 'en_US', ''))->toContain('uk-child-width-auto uk-flex-center"');
    expect(Buttons::html(['text_align' => 'left', 'text_align_breakpoint' => 'm', 'text_align_fallback' => 'center'], 'en_US', ''))->toContain('uk-flex-left@m uk-flex-center"');
});

it('prints this markup, and nothing around it', function () {
    expect(Buttons::html(['show_settings' => true, 'show_policy' => true, 'accept_text' => ' Yes ', 'policy_text' => 'Read & decide', 'button_size' => 'large', 'accept_style' => 'secondary'], 'en_US', "/it's"))->toBe(
        '<div class="uk-grid-small uk-child-width-auto" uk-grid>'
        . '<div><button type="button" class="el-accept uk-button uk-button-secondary uk-button-large" data-consent-button="accept" data-popups-close>Yes</button></div>'
        . '<div><button type="button" class="el-reject uk-button uk-button-default uk-button-large" data-consent-button="reject" data-popups-close>Reject</button></div>'
        . '<div><button type="button" class="el-settings uk-button uk-button-default uk-button-large" data-consent-button="settings" data-popups-close>Manage settings</button></div>'
        . '</div><div class="uk-margin-small-top uk-text-small"><a class="el-policy" href="/it&#039;s" data-consentbanner-policy>Read &amp; decide</a></div>',
    );
});

it('keeps the policy link without the settings button, and a text that is not UTF-8', function () {
    expect(Buttons::html(['show_policy' => true], 'en_US', '/p'))->toContain('href="/p"')->not->toContain('settings');
    expect(Buttons::html(['accept_text' => "Ja\xff"], 'en_US', ''))->toContain(">Ja\u{FFFD}<");
});

it('aligns from the screen size on that was chosen', function (mixed $align, mixed $breakpoint, mixed $fallback, string $classes) {
    expect(Buttons::html(['text_align' => $align, 'text_align_breakpoint' => $breakpoint, 'text_align_fallback' => $fallback], 'en_US', ''))
        ->toStartWith("<div class=\"uk-grid-small uk-child-width-auto{$classes}\" uk-grid>");
})->with([
    ['right', 's', 'left', ' uk-flex-right@s uk-flex-left'],
    ['center', 'm', 'right', ' uk-flex-center@m uk-flex-right'],
    ['left', 'l', null, ' uk-flex-left@l'],
    ['left', 'xl', 'evil', ' uk-flex-left@xl'],
    ['right', 'xxl', 'left', ' uk-flex-right'],
    ['justify', 'm', 'left', ''],
    [['left'], 'm', 'left', ''],
]);
