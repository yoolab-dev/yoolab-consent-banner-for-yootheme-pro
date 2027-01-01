<?php

declare(strict_types=1);

use ConsentBanner\StartingLayouts;

it('offers three banners that end only with an answer', function () {
    $layouts = json_decode((string) json_encode(StartingLayouts::all('en_US')), true);

    expect(array_keys($layouts))->toBe(['consentbanner-bar', 'consentbanner-corner', 'consentbanner-window']);
    foreach ($layouts as $layout) {
        expect($layout)->toMatchArray(['type' => 'popups_popup'])
            ->and($layout['props'])->toMatchArray(['close_button' => false, 'backdrop_close' => false])
            ->and($layout['name'])->toStartWith('Cookie banner: ');
        $buttons = [];
        array_walk_recursive($layout, function (mixed $value, string|int $key) use (&$buttons): void {
            if ($key === 'type') {
                $buttons[] = $value;
            }
        });
        expect(array_count_values($buttons)['consentbanner_buttons'])->toBe(1);
    }
});

it('gives reject the same style as accept', function () {
    preg_match_all('/"accept_style":"(\w+)","reject_style":"(\w+)"/', (string) json_encode(StartingLayouts::all('en_US')), $found);

    expect($found[1])->toHaveCount(3)->toBe($found[2]);
});

it('is this, field by field, as YOOtheme stores a layout', function () {
    $node = static fn(string $type, array $props, array $children = []): array => ['type' => $type, 'props' => $props, 'children' => $children];
    $popup = static fn(string $name, array $props, array $row): array => ['name' => $name, 'version' => '5.0.60', 'type' => 'popups_popup',
        'props' => $props + ['popup_key' => 'cookies', 'close_button' => false, 'backdrop_close' => false, 'trigger' => 'click', 'frequency' => 'always'], 'children' => [$row]];
    $title = $node('headline', ['content' => 'Your privacy', 'title_element' => 'h2', 'title_style' => 'h4']);
    $text = $node('text', ['content' => '<p>We use cookies to keep this site working and, only if you agree, for the purposes listed in the settings.</p>', 'margin_top' => 'small', 'margin_bottom' => 'small']);
    $buttons = static fn(array $props): array => $node('consentbanner_buttons', $props + ['show_settings' => true, 'show_policy' => true, 'accept_style' => 'primary', 'reject_style' => 'primary', 'settings_style' => 'default', 'margin_top' => 'default']);
    $layouts = StartingLayouts::all('en_US');

    expect(json_decode((string) json_encode($layouts), true))->toBe([
        'consentbanner-bar' => $popup('Cookie banner: bar', ['layout' => 'bar-bottom'], $node('row', ['layout' => '2-3,1-3'], [
            $node('column', ['width_medium' => '2-3'], [$title, $text]),
            $node('column', ['width_medium' => '1-3', 'vertical_align' => 'middle'], [$buttons(['button_size' => 'small', 'margin_top' => ''])]),
        ])),
        'consentbanner-corner' => $popup('Cookie banner: corner', ['layout' => 'slide-in-right'], $node('row', [], [$node('column', [], [$title, $text, $buttons(['button_size' => 'small', 'arrangement' => 'stacked'])])])),
        'consentbanner-window' => $popup('Cookie banner: window', ['layout' => 'modal', 'width' => 'default'], $node('row', [], [$node('column', [], [$title, $text, $buttons([])])])),
    ])->and(json_encode($layouts['consentbanner-corner']['children'][0]))->toContain('"props":{}'); // an empty list would be "[]", which YOOtheme does not read as props
});
