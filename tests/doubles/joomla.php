<?php

declare(strict_types=1);

// What the Joomla installer script and the plugin class need of Joomla, for unit tests: just enough to load the files and
// ask them. Answers come from $GLOBALS['joomla_test'].

namespace {
    defined('_JEXEC') || define('_JEXEC', 1); // the plugin's files end the request without it
}

namespace Joomla\DI {
    interface ServiceProviderInterface
    {
        public function register(Container $container): void;
    }

    final class Container
    {
        /** @var array<string, mixed> */
        public array $entries = [];

        public function set(string $key, mixed $value): static
        {
            $this->entries[$key] = $value;

            return $this;
        }
    }
}

namespace Joomla\CMS {
    final class Factory
    {
        public static function getApplication(): mixed
        {
            return $GLOBALS['joomla_test']['application'] ?? null;
        }
    }
}

namespace Joomla\CMS\Installer {
    interface InstallerScriptInterface {}

    final class InstallerAdapter {}
}

namespace Joomla\CMS\Language {
    /** Reads the package's own texts, as Joomla has by the time it runs the installer script. */
    final class Text
    {
        public static string $language = 'en-GB';

        public static function _(string $key): string
        {
            return (string) parse_ini_file(dirname(__DIR__, 2) . '/build/joomla/language/' . self::$language . '/plg_system_consentbanner.sys.ini', false, INI_SCANNER_RAW)[$key];
        }

        public static function sprintf(string $key, string ...$values): string
        {
            return vsprintf(self::_($key), $values);
        }
    }
}

namespace Joomla\CMS\Plugin {
    final class PluginHelper
    {
        public static function isEnabled(string $type, ?string $plugin = null): bool
        {
            return in_array("{$type}/{$plugin}", $GLOBALS['joomla_test']['enabled'] ?? [], true);
        }
    }
}
