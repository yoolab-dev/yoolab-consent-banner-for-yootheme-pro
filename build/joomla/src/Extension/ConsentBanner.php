<?php

declare(strict_types=1);

namespace Joomla\Plugin\System\ConsentBanner\Extension;

defined('_JEXEC') or exit;

use ConsentBanner\Guard;
use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\Event\Priority;
use Joomla\Event\SubscriberInterface;
use YOOtheme\Application;

// Based on the YOOtheme Starter Plugin entry file (MIT, see NOTICE).
final class ConsentBanner extends CMSPlugin implements SubscriberInterface
{
    /** @return array<string, array{string, int}> */
    public static function getSubscribedEvents(): array
    {
        // YOOtheme boots on this event at Priority::HIGH. Site and administrator: the editor runs in the latter.
        return ['onAfterInitialise' => ['onAfterInitialise', Priority::LOW]];
    }

    public function onAfterInitialise(): void
    {
        // YOOtheme Pro is not installed: stay inert.
        if (!class_exists(Application::class, false)) {
            return;
        }

        $root = dirname(__DIR__, 2);
        try {
            foreach (['/autoload.php', '/modules/consentbanner/bootstrap.php'] as $file) {
                // Requiring a missing file ends the request; no catch would see it.
                is_file($root . $file) || throw new \RuntimeException('Missing file: ' . $file);
            }
            require_once $root . '/autoload.php';
            class_exists(Guard::class) || throw new \RuntimeException('Missing file: Guard.php');

            Application::getInstance()->load($root . '/modules/consentbanner/bootstrap.php');
        } catch (\Throwable $e) {
            // A damaged installation: the site goes on without the plugin. No class of ours can be relied on here.
            error_log('consentbanner ' . json_encode(['event' => 'failed', 'level' => 'error', 'where' => 'boot', 'error' => $e::class, 'message' => $e->getMessage(), 'at' => basename($e->getFile()) . ':' . $e->getLine()], JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE));
        }
    }
}
