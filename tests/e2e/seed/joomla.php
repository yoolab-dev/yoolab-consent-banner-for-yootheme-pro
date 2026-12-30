<?php

declare(strict_types=1);

// php joomla.php <optin|optout|none> <site-wide: 0|1|languages> <locale>, in the site's root folder. Prints {slug: path}.
require getcwd() . '/configuration.php';
[$type, $sitewide, $locale] = array_slice($argv, 1) + ['optin', '0', 'en_GB'];
$site = new JConfig();
$db = new mysqli($site->host, $site->user, $site->password, $site->db);
$run = static fn(string $sql, array $values = []): mysqli_result|bool => $db->execute_query(str_replace('#__', $site->dbprefix, $sql), $values);

$urls = $siteArticles = [];
foreach ((require __DIR__ . '/layouts.php')(getcwd() . '/plugins/system/consentbanner', $locale) as $alias => $content) {
    // Same id on every run, so an open editor or a cache never points to a page that is gone.
    $id = $run('SELECT id FROM #__content WHERE alias = ?', [$alias])->fetch_row()[0] ?? null;
    if ($id === null) {
        $run("INSERT INTO #__content (asset_id, title, alias, introtext, `fulltext`, state, catid, created, created_by, modified, publish_up, images, urls, attribs, metadesc, metadata, access, language, note) VALUES (0, ?, ?, '', '', ?, 2, NOW(), 1, NOW(), '2020-01-01', '{}', '{}', '{}', '', '{}', 1, '*', '')", [$alias, $alias, str_starts_with($alias, 'site') ? 0 : 1]);
        $id = $db->insert_id;
        $run("INSERT INTO #__workflow_associations (item_id, stage_id, extension) VALUES (?, 1, 'com_content.article')", [$id]);
    }
    $run('UPDATE #__content SET `fulltext` = ? WHERE id = ?', [$content, $id]);
    if (str_starts_with($alias, 'site')) {
        $siteArticles[$alias] = $id;
    } else {
        $urls[$alias] = "/index.php?option=com_content&view=article&id={$id}&catid=2";
    }
}
$siteArticle = match ($sitewide) {
    '0' => 0,
    'languages' => $siteArticles['site-languages'],
    default => $siteArticles['site'],
};
$run("UPDATE #__extensions SET params = ? WHERE type = 'plugin' AND element = 'popups'", [json_encode(['site_article' => $siteArticle])]);
$run("UPDATE #__extensions SET enabled = 1 WHERE type = 'plugin' AND element IN ('popups', 'consentbanner')");
$style = $run("SELECT id, params FROM #__template_styles WHERE template = 'yootheme' AND home = '1'")->fetch_assoc();
$params = json_decode($style['params'], true) ?: [];
$params['config'] = json_encode((require __DIR__ . '/config.php')($type) + (json_decode($params['config'] ?? '{}', true) ?: []));
$run('UPDATE #__template_styles SET params = ? WHERE id = ?', [json_encode($params), $style['id']]);
echo json_encode($urls, JSON_UNESCAPED_SLASHES), "\n";
