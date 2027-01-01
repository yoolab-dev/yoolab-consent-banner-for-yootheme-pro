<?php

declare(strict_types=1);

// What the core needs of YOOtheme, for unit tests. app() hands out what a test put into $GLOBALS['yootheme_test'].

namespace YOOtheme {
    function app(string $class): object
    {
        return $GLOBALS['yootheme_test'][$class] ??= new $class();
    }

    final class Config
    {
        /** @var array<string, mixed> */
        public array $values = [];

        public function get(string $key): mixed
        {
            return $this->values[$key] ?? null;
        }
    }

    final class Metadata
    {
        /** @var array<string, array<string, mixed>> */
        public array $entries = [];

        /** @param array<string, mixed> $value */
        public function set(string $name, array $value): void
        {
            $this->entries[$name] = $value;
        }
    }

    final class Translator
    {
        /** @var list<string> */
        public array $files = [];

        public function __construct(public ?string $locale = null) {}

        public function getLocale(): ?string
        {
            return $this->locale;
        }

        public function addResource(string $file): void
        {
            $this->files[] = $file;
        }
    }

    final class Builder
    {
        /** As YOOtheme: a layout goes in as JSON and comes out as objects. */
        public function load(string $json): object
        {
            return (object) ['loaded' => json_decode($json, false, flags: JSON_THROW_ON_ERROR)];
        }
    }
}

namespace YOOtheme\Http {
    final class Request
    {
        public function __construct(private string $method, private ?string $path) {}

        public function getMethod(): string
        {
            return $this->method;
        }

        public function getAttribute(string $name): mixed
        {
            return match (true) {
                $name !== 'route' || $this->path === null => null,
                $this->path === '' => new \stdClass(), // a route of another kind
                default => new class ($this->path) {
                    public function __construct(private string $path) {}

                    public function getPath(): string
                    {
                        return $this->path;
                    }
                },
            };
        }
    }

    final class Response
    {
        public mixed $json = null;

        public function __construct(private string $body = '{}', private int $status = 200) {}

        public function getStatusCode(): int
        {
            return $this->status;
        }

        public function getBody(): string
        {
            return $this->body;
        }

        public function withJson(mixed $data): self
        {
            $new = clone $this;
            $new->json = $data;

            return $new;
        }
    }
}
