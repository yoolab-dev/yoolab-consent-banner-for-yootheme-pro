<?php

declare(strict_types=1);

use ConsentBanner\Guard;
use ConsentBanner\Site;

// Loaded by YOOtheme inside WordPress or Joomla only.
if (!defined('ABSPATH')) {
    defined('_JEXEC') || exit;
}

$styles = ['Default' => 'default', 'Primary' => 'primary', 'Secondary' => 'secondary', 'Text' => 'text'];

return [
    'name' => 'consentbanner_buttons',
    'title' => 'Consent Buttons',
    'group' => 'yoolab',
    'icon' => '${url:images/icon.svg}',
    'iconSmall' => '${url:images/iconSmall.svg}',
    'element' => true,
    'width' => 500,
    'defaults' => [
        'accept_style' => 'primary',
        'reject_style' => 'primary',
        'show_settings' => true,
        'settings_style' => 'default',
        'show_policy' => true,
        'margin_top' => 'default',
        'margin_bottom' => 'default',
    ],
    'placeholder' => [],
    'templates' => [
        'render' => __DIR__ . '/templates/template.php',
        'content' => __DIR__ . '/templates/content.php',
    ],
    'transforms' => [
        'render' => static function (object $node, array $params): void {
            Guard::run('script', Site::addScript(...)); // without it YOOtheme's own banner shows
            $parents = is_array($params['path'] ?? null) ? $params['path'] : [];
            $node->props = ['in_popup' => array_any($parents, static fn(mixed $parent): bool => is_object($parent) && ($parent->type ?? null) === 'popups_popup')] + (array) ($node->props ?? []);
        },
    ],
    // YOOtheme shows the label of a select as a heading beside it: "aria-label" is the name a screen reader reads.
    'fields' => [
        'accept_text' => ['label' => 'Accept button', 'description' => 'Leave the texts empty to use ours in the language of each page: English, German, Spanish, French or Portuguese.'],
        'accept_style' => ['label' => 'Accept button style', 'type' => 'select', 'attrs' => ['aria-label' => 'Accept button style'], 'options' => $styles],
        'reject_text' => ['label' => 'Reject button'],
        'reject_style' => ['label' => 'Reject button style', 'type' => 'select', 'attrs' => ['aria-label' => 'Reject button style'], 'options' => $styles, 'description' => 'Give it the same weight as the accept button: refusing must be as easy as accepting.'],
        'show_settings' => ['label' => 'Settings button', 'type' => 'checkbox', 'text' => 'Show a button that opens the choice by category'],
        'settings_text' => ['label' => 'Settings button text', 'show' => 'show_settings'],
        'settings_style' => ['label' => 'Settings button style', 'type' => 'select', 'attrs' => ['aria-label' => 'Settings button style'], 'options' => $styles, 'show' => 'show_settings'],
        'show_policy' => ['label' => 'Privacy policy', 'type' => 'checkbox', 'text' => 'Show a link to the privacy policy', 'description' => 'The address is the one in Settings > Consent Manager.'],
        'policy_text' => ['label' => 'Privacy policy text', 'show' => 'show_policy'],
        'button_size' => ['label' => 'Size', 'type' => 'select', 'attrs' => ['aria-label' => 'Size'], 'options' => ['Small' => 'small', 'Default' => '', 'Large' => 'large']],
        'arrangement' => ['label' => 'Arrangement', 'type' => 'select', 'attrs' => ['aria-label' => 'Arrangement'], 'options' => ['Side by side' => '', 'One below the other' => 'stacked']],
        'position' => '${builder.position}',
        'position_left' => '${builder.position_left}',
        'position_right' => '${builder.position_right}',
        'position_top' => '${builder.position_top}',
        'position_bottom' => '${builder.position_bottom}',
        'position_z_index' => '${builder.position_z_index}',
        'margin_top' => '${builder.margin_top}',
        'margin_bottom' => '${builder.margin_bottom}',
        'text_align' => '${builder.text_align}',
        'text_align_breakpoint' => '${builder.text_align_breakpoint}',
        'text_align_fallback' => '${builder.text_align_fallback}',
        'visibility' => '${builder.visibility}',
        'name' => '${builder.name}',
        'status' => '${builder.status}',
        'source' => '${builder.source}',
        'id' => '${builder.id}',
        'class' => '${builder.cls}',
        'attributes' => '${builder.attrs}',
        'transform' => '${builder.transform}',
        'css' => ['label' => 'CSS', 'type' => 'editor', 'editor' => 'code', 'mode' => 'css', 'attrs' => ['debounce' => 500, 'hints' => ['.el-element', '.el-accept', '.el-reject', '.el-settings', '.el-policy']]],
    ],
    'fieldset' => [
        'default' => [
            'type' => 'tabs',
            'fields' => [
                ['title' => 'Content', 'fields' => ['accept_text', 'reject_text', 'show_settings', 'settings_text', 'show_policy', 'policy_text']],
                [
                    'title' => 'Settings',
                    'fields' => [
                        'accept_style', 'reject_style', 'settings_style', 'button_size', 'arrangement',
                        ['label' => 'General', 'type' => 'group', 'fields' => [
                            'position', 'position_left', 'position_right', 'position_top', 'position_bottom', 'position_z_index',
                            'margin_top', 'margin_bottom', 'text_align', 'text_align_breakpoint', 'text_align_fallback', 'visibility',
                        ]],
                    ],
                ],
                '${builder.advanced}',
            ],
        ],
    ],
];
