<?php

// Install guard, and a hint when Builder Popups is missing. The plugin keeps no data of its own; its element is stored in the
// page layouts, and uninstalling leaves the layouts alone.

declare(strict_types=1);

\defined('_JEXEC') || exit;

use Joomla\CMS\Factory;
use Joomla\CMS\Installer\InstallerAdapter;
use Joomla\CMS\Installer\InstallerScriptInterface;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;

return new class () implements ServiceProviderInterface {
    public function register(Container $container): void
    {
        $container->set(InstallerScriptInterface::class, new class () implements InstallerScriptInterface {
            public function install(InstallerAdapter $adapter): bool
            {
                return true;
            }

            public function update(InstallerAdapter $adapter): bool
            {
                return true;
            }

            public function uninstall(InstallerAdapter $adapter): bool
            {
                return true;
            }

            public function preflight(string $type, InstallerAdapter $adapter): bool
            {
                if ($type === 'uninstall') {
                    return true;
                }

                // Joomla's console looks for these texts beside the package's folder, not in it, and would show their keys.
                Factory::getApplication()->getLanguage()->load('plg_system_consentbanner.sys', __DIR__);

                $problems = [];
                // Joomla ignores a minimum PHP in the install manifest; this is the only guard. The plugin's
                // code targets PHP 8.4 and would break every request on older PHP with a parse error.
                if (PHP_VERSION_ID < 80400) {
                    $problems[] = Text::sprintf('PLG_SYSTEM_CONSENTBANNER_INSTALL_PHP', '8.4', PHP_VERSION);
                }
                // The latest patch of the site's own Joomla line, on the day of the release. The update feed names the same
                // lines, but cannot express the patch.
                $minimum = version_compare(JVERSION, '6.0', '>=') ? '6.2.2' : '5.4.12';
                if (version_compare(JVERSION, $minimum, '<')) {
                    $problems[] = Text::sprintf('PLG_SYSTEM_CONSENTBANNER_INSTALL_JOOMLA', $minimum, JVERSION);
                }
                if ($problems === []) {
                    return true;
                }

                Factory::getApplication()->enqueueMessage(
                    htmlspecialchars(Text::sprintf('PLG_SYSTEM_CONSENTBANNER_INSTALL_NEEDS', isset($problems[1]) ? Text::sprintf('PLG_SYSTEM_CONSENTBANNER_INSTALL_BOTH', ...$problems) : $problems[0]), ENT_QUOTES, 'UTF-8'),
                    'error',
                );

                return false;
            }

            public function postflight(string $type, InstallerAdapter $adapter): bool
            {
                if ($type !== 'uninstall' && !PluginHelper::isEnabled('system', 'popups')) {
                    Factory::getApplication()->enqueueMessage(htmlspecialchars(Text::_('PLG_SYSTEM_CONSENTBANNER_INSTALL_POPUPS'), ENT_QUOTES, 'UTF-8'), 'warning');
                }

                return true;
            }
        });
    }
};
