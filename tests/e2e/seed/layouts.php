<?php

declare(strict_types=1);

// The pages of the browser checks, for both CMSs: {slug: stored layout}. $plugin is the plugin's folder on the site,
// $locale the language of the starting layouts. "site" is the page of the site-wide popups.
return static function (string $plugin, string $locale): array {
    foreach (['Language', 'Texts', 'StartingLayouts'] as $class) {
        require_once "{$plugin}/modules/consentbanner/src/{$class}.php";
    }
    $presets = array_map(static function (array $popup): array {
        $popup['props']->name = $popup['name']; // as YOOtheme does when a preset is inserted
        unset($popup['name'], $popup['version']);

        return $popup;
    }, ConsentBanner\StartingLayouts::all($locale));

    $node = static fn(string $type, array $props = [], array $children = []): array => ['type' => $type, 'props' => (object) $props] + ($children === [] ? [] : ['children' => $children]);
    $popup = static fn(array $props, array $elements): array => $node('popups_popup', $props, [$node('row', [], [$node('column', [], $elements)])]);
    $title = static fn(string $text): array => $node('headline', ['content' => $text, 'title_element' => 'h1']);
    $page = static fn(array $elements): string => '<!-- ' . json_encode(['version' => '5.0.60'] + $node('layout', [], [$node('section', ['style' => 'default'], [$node('row', [], [$node('column', [], $elements)])])]), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . ' -->';

    $host = [$title('Host'), $node('html', ['content' => '<a class="prefs" href="#consent-settings">Cookie settings</a>'])];
    $offer = $popup(['title' => 'Offer', 'popup_key' => 'offer', 'trigger' => 'load', 'frequency' => 'always'], [$title('Offer')]);
    $own = $node('consentbanner_buttons', ['accept_text' => 'Tudo bem!', 'reject_text' => 'Não, obrigado', 'show_settings' => true, 'settings_text' => 'Escolher']);

    return [
        'cb-bar' => $page([...$host, $presets['consentbanner-bar'], $offer]),
        'cb-corner' => $page([...$host, $presets['consentbanner-corner'], $offer]),
        'cb-window' => $page([...$host, $presets['consentbanner-window'], $offer]),
        // Settings that must not matter: a trigger, a frequency cap and a close button.
        'cb-own' => $page([...$host, $popup(['title' => 'Own', 'popup_key' => 'cookies', 'trigger' => 'load', 'frequency' => 'session', 'close_button' => true], [$title('Cookies'), $own]), $offer]),
        'cb-hidden' => $page([...$host, $popup(['title' => 'Members', 'popup_key' => 'cookies', 'audience' => 'members'], [$own])]),
        'cb-outside' => $page([...$host, $own]),
        'cb-none' => $page($host),
        'site' => $page([$presets['consentbanner-bar']]),
    ];
};
