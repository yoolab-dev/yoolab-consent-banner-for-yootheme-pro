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
