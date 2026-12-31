<?php

declare(strict_types=1);

// The pages of the browser checks, for both CMSs: {slug: stored layout}. $plugin is the plugin's folder on the site,
// $locale the language of the starting layouts. "site" and "site-languages" hold site-wide popups.
return static function (string $plugin, string $locale): array {
    foreach (['Language', 'Texts', 'StartingLayouts'] as $class) {
        require_once "{$plugin}/modules/consentbanner/src/{$class}.php";
    }
    // A preset keeps its name when it is inserted: Builder Popups gives it to the dialog. The version is the library's.
    $presets = array_map(static fn(array $popup): array => array_diff_key($popup, ['version' => true]), ConsentBanner\StartingLayouts::all($locale));

    $node = static fn(string $type, array $props = [], array $children = []): array => ['type' => $type, 'props' => (object) $props] + ($children === [] ? [] : ['children' => $children]);
    $popup = static fn(array $props, array $elements): array => $node('popups_popup', $props, [$node('row', [], [$node('column', [], $elements)])]);
    $title = static fn(string $text): array => $node('headline', ['content' => $text, 'title_element' => 'h1']);
    $page = static fn(array $elements): string => '<!-- ' . json_encode(['version' => '5.0.60'] + $node('layout', [], [$node('section', ['style' => 'default'], [$node('row', [], [$node('column', [], $elements)])])]), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . ' -->';

    $host = [$title('Host'), $node('html', ['content' => '<a class="prefs" href="#consent-settings">Cookie settings</a>'])];
    $offer = $popup(['title' => 'Offer', 'popup_key' => 'offer', 'trigger' => 'load', 'frequency' => 'always'], [$title('Offer')]);
    $own = $node('consentbanner_buttons', ['accept_text' => 'Tudo bem!', 'reject_text' => 'Não, obrigado', 'show_settings' => true, 'settings_text' => 'Escolher']);
    // A starting layout with other settings of the popup.
    $with = static fn(string $preset, array $props): array => ['props' => (object) ($props + (array) $presets["consentbanner-{$preset}"]['props'])] + $presets["consentbanner-{$preset}"];
    $veto = "<script>document.addEventListener('popups:beforeopen', event => event.detail.key === 'popups-cookies' && event.preventDefault())</script>";
    $links = $node('html', ['content' => implode('', array_map(static fn(int $n): string => "<p>Paragraph {$n} with a <a href=\"/?n={$n}\">link {$n}</a></p>", range(1, 60)))]);
    $two = $node('html', ['content' => '<p><a href="#one">One</a> and <a href="#two">two</a></p>']);

    return [
        'cb-bar' => $page([...$host, $presets['consentbanner-bar'], $offer]),
        'cb-corner' => $page([...$host, $presets['consentbanner-corner'], $offer]),
        'cb-window' => $page([...$host, $presets['consentbanner-window'], $offer]),
        // Settings that must not matter: a trigger, a frequency cap and a close button.
        'cb-own' => $page([...$host, $popup(['title' => 'Own', 'popup_key' => 'cookies', 'trigger' => 'load', 'frequency' => 'session', 'close_button' => true], [$title('Cookies'), $own]), $offer]),
        // No texts of its own: the buttons speak the language of each page.
        'cb-own-language' => $page([...$host, $popup(['title' => 'Own language', 'popup_key' => 'cookies'], [$node('consentbanner_buttons', ['show_settings' => true, 'show_policy' => true])]), $offer]),
        'cb-hidden' => $page([...$host, $popup(['title' => 'Members', 'popup_key' => 'cookies', 'audience' => 'members'], [$own])]),
        'cb-outside' => $page([...$host, $own]),
        // Banners nobody can see on a large screen, or at all: a class on the popup, "Visibility" of the buttons, code of the site.
        'cb-hide-bar' => $page([...$host, $with('bar', ['class' => 'uk-hidden@m']), $offer]),
        'cb-hide-window' => $page([...$host, $with('window', ['class' => 'uk-hidden@m']), $offer]),
        'cb-hide-buttons' => $page([...$host, $popup(['title' => 'Own', 'popup_key' => 'cookies', 'layout' => 'bar-bottom'], [$title('Cookies'), $node('consentbanner_buttons', ['visibility' => 'hidden-m'])]), $offer]),
        'cb-veto' => $page([...$host, $node('html', ['content' => $veto]), $presets['consentbanner-bar'], $offer]),
        // Our popup goes without an answer: by its own timer, and for another popup.
        'cb-timer' => $page([...$host, $with('bar', ['auto_close' => 2]), $offer]),
        'cb-swap' => $page([...$host, $popup(['title' => 'Own', 'popup_key' => 'cookies'], [$node('html', ['content' => '<a class="swap" href="#popups-offer">Offer</a>']), $own]), $offer]),
        // Many links for the Tab key, under a bar and under a card.
        'cb-long' => $page([...$host, $links, $presets['consentbanner-bar']]),
        'cb-long-top' => $page([...$host, $links, $with('bar', ['layout' => 'bar-top'])]),
        'cb-long-corner' => $page([...$host, $links, $presets['consentbanner-corner']]),
        'cb-none' => $page($host),
        'cb-editor' => $page($host), // editor.js builds and saves a banner here: no other check looks at this page
        // For the keyboard and axe-core (a11y.e2e.js): nothing on the page but links and one banner.
        'cb-a11y-bar' => $page([...$host, $two, $presets['consentbanner-bar']]),
        'cb-a11y-corner' => $page([...$host, $two, $presets['consentbanner-corner']]),
        'cb-a11y-window' => $page([...$host, $two, $presets['consentbanner-window']]),
        'site' => $page([$presets['consentbanner-bar']]),
        // Site-wide, one banner per language: Italian and Arabic visitors have none and must get YOOtheme's own.
        'site-languages' => $page(array_map(static fn(string $tag, string $text): array => $popup(
            ['title' => "Cookies {$tag}", 'popup_key' => "cookies-{$tag}", 'languages' => $tag],
            [$title($text), $node('consentbanner_buttons', ['show_settings' => true])],
        ), ['de', 'pt-BR', 'en'], ['Cookies auf Deutsch', 'Cookies em português', 'Cookies in English'])),
    ];
};
