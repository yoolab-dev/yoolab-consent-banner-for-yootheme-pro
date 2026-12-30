<?php

// wp eval-file wordpress.php <optin|optout|none> <site-wide: 0|1>   Prints {slug: address}.
// No strict_types: WP-CLI runs this file through eval(), which refuses it.
[$type, $sitewide] = $args + ['optin', '0'];
$layouts = (require __DIR__ . '/layouts.php')(WP_PLUGIN_DIR . '/yoolab-consent-banner-for-yootheme-pro', get_locale());
$urls = [];
foreach ($layouts as $slug => $content) {
    $old = get_page_by_path($slug);
    $id = wp_insert_post(wp_slash(['ID' => $old->ID ?? 0, 'post_type' => 'page', 'post_name' => $slug, 'post_title' => $slug, 'post_status' => str_starts_with($slug, 'site') ? 'private' : 'publish', 'post_content' => $content]));
    if ($slug === 'site') {
        $sitewide ? update_option('yoolab_popups_site_page', $id) : delete_option('yoolab_popups_site_page');
    } elseif (!str_starts_with($slug, 'site')) {
        $urls[$slug] = (string) get_permalink($id);
    }
}
$config = json_decode((string) get_theme_mod('config', '{}'), true) ?: [];
set_theme_mod('config', wp_json_encode((require __DIR__ . '/config.php')($type) + $config));
echo json_encode($urls, JSON_UNESCAPED_SLASHES), "\n";
