<?php

declare(strict_types=1);

namespace ConsentBanner;

use YOOtheme\Translator;

/** Adds our labels to YOOtheme's translator, so the editor shows them in the administrator's language. */
final class Translations
{
    public function __construct(private readonly Translator $translator) {}

    public function handle(): void
    {
        Guard::run('translations', function (): void {
            $file = Language::file('languages', (string) $this->translator->getLocale());
            if ($file !== null) {
                $this->translator->addResource($file);
            }
        });
    }
}
