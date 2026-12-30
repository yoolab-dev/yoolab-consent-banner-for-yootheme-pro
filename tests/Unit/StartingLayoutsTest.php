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
