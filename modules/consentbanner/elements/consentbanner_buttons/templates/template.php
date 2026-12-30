<?php

/**
 * @var array<string, mixed> $props
 * @var array<string, mixed> $attrs
 * @var YOOtheme\View        $this
 */

use ConsentBanner\Buttons;
use ConsentBanner\Guard;
use ConsentBanner\Site;
use ConsentBanner\Texts;

// Loaded by YOOtheme inside WordPress or Joomla only.
if (!defined('ABSPATH')) {
    defined('_JEXEC') || exit;
}

// After a fault this element prints nothing; without its buttons the script leaves YOOtheme's own banner in place.
// Buttons::html() and YOOtheme's element builder escape every value.
// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped
echo Guard::run('buttons', function () use ($props, $attrs) {
    $locale = Site::locale();
    $html = Buttons::html($props, $locale, Site::policy());

    if (Site::isEditor()) {
        foreach ([
            'This element works only inside a Popup element (Yoolab Builder Popups). The popup becomes the cookie banner.' => empty($props['in_popup']),
            'The Consent Manager is off, so visitors see no cookie banner. Turn it on in Settings > Consent Manager.' => !Site::consentIsOn(),
        ] as $hint => $show) {
            $html .= $show ? '<div class="uk-alert-warning" uk-alert>' . htmlspecialchars(Texts::get($hint, $locale)) . '</div>' : '';
        }
    } elseif (empty($props['in_popup'])) {
        return ''; // nothing would answer to these buttons
    }

    return $this->el('div')($props, $attrs, $html);
}, '');
