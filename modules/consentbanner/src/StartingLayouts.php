<?php

declare(strict_types=1);

namespace ConsentBanner;

use YOOtheme\Builder;
use YOOtheme\Http\Request;
use YOOtheme\Http\Response;

use function YOOtheme\app;

/**
 * Three ready cookie banners in YOOtheme's own library, under "My Presets". They are added to the answer the editor gets
 * and never stored: they leave with the plugin. A preset saved under the same name in the library is a copy of the user's.
 */
final class StartingLayouts
{
    /** The YOOtheme Pro version these layouts were written for: older ones go through its updates, which change them. */
    private const VERSION = '5.0.60';

    /**
     * @param Request $request untyped on purpose: YOOtheme's container would build a class-typed parameter anew
     * @param callable(Request): Response $next
     */
    public function handle($request, callable $next): Response
    {
        $response = $next($request);

        return Guard::run('library', static function () use ($request, $response): Response {
            $route = $request->getAttribute('route');
            if (!is_object($route) || !method_exists($route, 'getPath') || $route->getPath() !== '/builder/library' || $request->getMethod() !== 'GET') {
                return $response;
            }
            // Without Builder Popups the presets would be elements nobody can open.
            if ($response->getStatusCode() !== 200 || !class_exists(\YoolabPopups\PopupSettings::class)) {
                return $response;
            }
            $stored = json_decode((string) $response->getBody(), true, flags: JSON_THROW_ON_ERROR);
            $ours = array_map(static fn(array $node): mixed => app(Builder::class)->load(json_encode($node, JSON_THROW_ON_ERROR)), self::all(Site::locale()));

            return $response->withJson((is_array($stored) ? $stored : []) + $ours);
        }, $response);
    }

    /** @return array<string, array<string, mixed>> library id => popup */
    public static function all(string $locale): array
    {
        $t = static fn(string $text): string => Texts::get($text, $locale);
        $node = static fn(string $type, array $props = [], array $children = []): array => ['type' => $type, 'props' => (object) $props, 'children' => $children];
        $title = $node('headline', ['content' => $t('Your privacy'), 'title_element' => 'h2', 'title_style' => 'h4']);
        $text = $node('text', ['content' => '<p>' . htmlspecialchars($t('We use cookies to keep this site working and, only if you agree, for the purposes listed in the settings.')) . '</p>', 'margin_top' => 'small', 'margin_bottom' => 'small']);
        $buttons = static fn(array $props = []): array => $node('consentbanner_buttons', $props + ['show_settings' => true, 'show_policy' => true, 'accept_style' => 'primary', 'reject_style' => 'primary', 'settings_style' => 'default', 'margin_top' => 'default']);
        $popup = static fn(string $name, array $props, array $columns): array => [
            'name' => $t($name),
            'version' => self::VERSION,
            // No close button and no closing by a click outside: neither would be an answer.
        ] + $node(
            'popups_popup',
            // The name is what screen readers announce.
            $props + ['name' => $t('Your privacy'), 'popup_key' => 'cookies', 'close_button' => false, 'backdrop_close' => false, 'trigger' => 'click', 'frequency' => 'always'],
            [$node('row', count($columns) === 2 ? ['layout' => '2-3,1-3'] : [], $columns)],
        );

        return [
            'consentbanner-bar' => $popup('Cookie banner: bar', ['layout' => 'bar-bottom'], [
                $node('column', ['width_medium' => '2-3'], [$title, $text]),
                $node('column', ['width_medium' => '1-3', 'vertical_align' => 'middle'], [$buttons(['button_size' => 'small', 'margin_top' => ''])]),
            ]),
            'consentbanner-corner' => $popup('Cookie banner: corner', ['layout' => 'slide-in-right'], [$node('column', [], [$title, $text, $buttons(['button_size' => 'small', 'arrangement' => 'stacked'])])]),
            'consentbanner-window' => $popup('Cookie banner: window', ['layout' => 'modal', 'width' => 'default'], [$node('column', [], [$title, $text, $buttons()])]),
        ];
    }
}
