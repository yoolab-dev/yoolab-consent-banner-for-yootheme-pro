<?php

declare(strict_types=1);

defined('_JEXEC') or exit;

use Joomla\CMS\Extension\PluginInterface;
use Joomla\CMS\Factory;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;
use Joomla\Plugin\System\ConsentBanner\Extension\ConsentBanner;

return new class () implements ServiceProviderInterface {
    public function register(Container $container): void
    {
        $container->set(PluginInterface::class, function () {
            $plugin = new ConsentBanner((array) PluginHelper::getPlugin('system', 'consentbanner'));
            $plugin->setApplication(Factory::getApplication());

            return $plugin;
        });
    }
};
