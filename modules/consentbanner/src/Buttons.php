<?php

declare(strict_types=1);

namespace ConsentBanner;

/** The markup of the Consent Buttons element. `data-consent-button` is YOOtheme's own contract, `data-popups-close` Builder Popups'. */
final class Buttons
{
    private const STYLES = ['default', 'primary', 'secondary', 'text'];

    /** Accept and Reject are always there: a banner without a way to say no is not what this plugin is for. */
    private const ACTIONS = ['accept' => 'Accept', 'reject' => 'Reject', 'settings' => 'Manage settings'];

    /**
     * @param array<mixed> $props
     * @param string $policy address of the privacy policy, or ''
     */
    public static function html(array $props, string $locale, string $policy): string
    {
        $size = in_array($props['button_size'] ?? '', ['small', 'large'], true) ? " uk-button-{$props['button_size']}" : '';
        $stacked = ($props['arrangement'] ?? '') === 'stacked';
        $html = '';

        foreach (self::ACTIONS as $action => $text) {
            if ($action === 'settings' && empty($props['show_settings'])) {
                continue;
            }

            $style = $props["{$action}_style"] ?? null;
            $style = in_array($style, self::STYLES, true) ? $style : 'default';
            $html .= sprintf(
                '<div><button type="button" class="el-%1$s uk-button uk-button-%2$s%3$s" data-consent-button="%1$s" data-popups-close>%4$s</button></div>',
                $action,
                $style,
                ($style === 'text' ? '' : $size) . ($stacked && $style !== 'text' ? ' uk-width-1-1' : ''),
                self::escape(self::text($props["{$action}_text"] ?? null, $text, $locale)),
            );
        }

        $html = sprintf('<div class="uk-grid-small %s%s" uk-grid>%s</div>', $stacked ? 'uk-child-width-1-1' : 'uk-child-width-auto', self::align($props), $html);

        if ($policy !== '' && !empty($props['show_policy'])) {
            $html .= sprintf(
                '<div class="uk-margin-small-top uk-text-small"><a class="el-policy" href="%s" data-consentbanner-policy>%s</a></div>',
                self::escape($policy),
                self::escape(self::text($props['policy_text'] ?? null, 'Privacy policy', $locale)),
            );
        }

        return $html;
    }

    /** The editor's text, else ours in the language of the page. */
    private static function text(mixed $value, string $default, string $locale): string
    {
        $value = is_string($value) ? trim($value) : '';

        return $value !== '' ? $value : Texts::get($default, $locale);
    }

    /**
     * YOOtheme's "Text Alignment" moves text, not the columns of a grid.
     *
     * @param array<mixed> $props
     */
    private static function align(array $props): string
    {
        $flex = ['left' => 'uk-flex-left', 'center' => 'uk-flex-center', 'right' => 'uk-flex-right'];
        $align = $props['text_align'] ?? null;
        if (!is_string($align) || !isset($flex[$align])) {
            return '';
        }

        $breakpoint = $props['text_align_breakpoint'] ?? null;
        if (!in_array($breakpoint, ['s', 'm', 'l', 'xl'], true)) {
            return " {$flex[$align]}";
        }

        $fallback = $props['text_align_fallback'] ?? null;

        return " {$flex[$align]}@{$breakpoint}" . (is_string($fallback) && isset($flex[$fallback]) ? " {$flex[$fallback]}" : '');
    }

    private static function escape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    }
}
