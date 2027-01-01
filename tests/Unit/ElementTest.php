<?php

declare(strict_types=1);

it('gives each list of the editor a name for screen readers', function () {
    $fields = (require dirname(__DIR__, 2) . '/modules/consentbanner/elements/consentbanner_buttons/element.php')['fields'];
    $lists = array_filter($fields, static fn(mixed $field): bool => is_array($field) && ($field['type'] ?? '') === 'select');

    expect(array_keys($lists))->toBe(['accept_style', 'reject_style', 'settings_style', 'button_size', 'arrangement']);
    foreach ($lists as $list) {
        expect($list['attrs'] ?? null)->toBe(['aria-label' => $list['label']]);
    }
});
