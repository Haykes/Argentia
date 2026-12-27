<?php

declare(strict_types=1);

namespace App\Catalog;

/**
 * @phpstan-type Screen array{
 *     id: string, area: string, title: string, path: string, shot: string,
 *     hint: string, fields: non-empty-list<string>
 * }
 */
final readonly class ScreenCatalog
{
    public function __construct(private string $filename)
    {
    }

    /** @return non-empty-list<Screen> */
    public function screens(): array
    {
        $json = file_get_contents($this->filename);
        if (false === $json) {
            throw new \RuntimeException('Impossible de lire le catalogue.');
        }
        $items = json_decode($json, true, 16, JSON_THROW_ON_ERROR);
        if (!is_array($items) || !array_is_list($items) || [] === $items) {
            throw new \UnexpectedValueException('Le catalogue doit être une liste non vide.');
        }

        $ids = [];
        foreach ($items as $index => $item) {
            if (!is_array($item) || !$this->isValid($item)) {
                throw new \UnexpectedValueException("Fiche invalide à la position $index.");
            }
            if (isset($ids[$item['id']])) {
                throw new \UnexpectedValueException("Identifiant en double à la position $index.");
            }
            $ids[$item['id']] = true;
        }

        /** @var non-empty-list<Screen> $items */
        return $items;
    }

    /**
     * @param array<array-key, mixed> $item
     * @phpstan-assert-if-true Screen $item
     */
    private function isValid(array $item): bool
    {
        $keys = ['id', 'area', 'title', 'path', 'shot', 'hint'];
        foreach ($keys as $key) {
            if (!$this->hasText($item[$key] ?? null)) {
                return false;
            }
        }
        if (count($item) !== count($keys) + 1 || !preg_match('/^[a-z][a-z0-9_-]*$/D', $item['id'])) {
            return false;
        }
        $fields = $item['fields'] ?? null;

        return is_array($fields) && array_is_list($fields) && [] !== $fields
            && count(array_filter($fields, $this->hasText(...))) === count($fields);
    }

    /** @phpstan-assert-if-true string $text */
    private function hasText(mixed $text): bool
    {
        return is_string($text) && '' !== trim($text);
    }
}
