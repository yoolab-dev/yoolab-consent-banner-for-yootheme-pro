<?php

declare(strict_types=1);

// The three starting layouts in the answer of YOOtheme's library, and our labels in its translator.

use ConsentBanner\StartingLayouts;
use ConsentBanner\Translations;
use YOOtheme\Config;
use YOOtheme\Http\Request;
use YOOtheme\Http\Response;
use YOOtheme\Translator;

require_once __DIR__ . '/../doubles/yootheme.php';

const OURS = ['consentbanner-bar', 'consentbanner-corner', 'consentbanner-window'];

function library(Response $answer, string $method = 'GET', ?string $path = '/builder/library'): Response
{
    return new StartingLayouts()->handle(new Request($method, $path), static fn(): Response => $answer);
}

beforeEach(function () {
    $GLOBALS['yootheme_test'] = [];
    $config = new Config();
    $config->values = ['locale.code' => 'de_DE'];
    $GLOBALS['yootheme_test'][Config::class] = $config;
    $this->log = (string) tempnam(sys_get_temp_dir(), 'consentbanner');
    ini_set('error_log', $this->log);
});
afterEach(fn() => unlink($this->log));

it('leaves the library alone without Builder Popups', function () {
    $answer = new Response('{"mine":{"name":"Mine"}}');

    expect(library($answer))->toBe($answer);
});

describe('with Builder Popups', function () {
    beforeEach(fn() => class_exists(\YoolabPopups\PopupSettings::class, false) || class_alias(stdClass::class, \YoolabPopups\PopupSettings::class));

    it('adds three layouts in the language of the page, loaded by YOOtheme', function () {
        $json = library(new Response('{"mine":{"name":"Mine"}}'))->json;

        expect(array_keys($json))->toBe(['mine', ...OURS])
            ->and($json['mine'])->toBe(['name' => 'Mine'])
            ->and($json['consentbanner-bar']->loaded->type)->toBe('popups_popup')
            ->and($json['consentbanner-bar']->loaded->name)->toBe(StartingLayouts::all('de_DE')['consentbanner-bar']['name'])->not->toStartWith('Cookie banner:');
    });

    it('never replaces a layout the user saved', function () {
        expect(library(new Response('{"consentbanner-bar":{"name":"Mine"}}'))->json['consentbanner-bar'])->toBe(['name' => 'Mine']);
    });

    it('offers them on a site with an empty library', function (string $body) {
        expect(array_keys(library(new Response($body))->json))->toBe(OURS);
    })->with(['[]', '{}', 'null']);

    it('leaves every other answer alone', function (Response $answer, string $method, ?string $path) {
        expect(library($answer, $method, $path))->toBe($answer)->and(file_get_contents($this->log))->toBe('');
    })->with([
        'saving a layout' => [new Response(), 'POST', '/builder/library'],
        'another route' => [new Response(), 'GET', '/builder/image'],
        'no route' => [new Response(), 'GET', null],
        'a route without a path' => [new Response(), 'GET', ''],
        'an error' => [new Response('{}', 403), 'GET', '/builder/library'],
    ]);

    it('hands on an answer it cannot read, and says so in the log', function () {
        $answer = new Response('<html>');

        expect(library($answer))->toBe($answer)->and(file_get_contents($this->log))->toContain('"where":"library"');
    });
});

it('adds the labels of the administrator\'s language', function (?string $locale, array $files) {
    $translator = new Translator($locale);
    new Translations($translator)->handle();

    expect(array_map(basename(...), $translator->files))->toBe($files)->and(file_get_contents($this->log))->toBe('');
})->with([['de_DE', ['de_DE.json']], ['pt_PT', ['pt_BR.json']], ['en_US', []], [null, []]]);
