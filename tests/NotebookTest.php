<?php

declare(strict_types=1);

namespace App\Tests;

use App\Catalog\ScreenCatalog;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

final class NotebookTest extends WebTestCase
{
    public function testFullCatalogAndNoUserData(): void
    {
        $browser = self::createClient();
        $page = $browser->request('GET', '/');
        self::assertResponseIsSuccessful();
        self::assertResponseNotHasHeader('Set-Cookie');
        self::assertSelectorExists('html[lang=fr]');
        self::assertSelectorCount(34, 'button[data-screen]');
        self::assertSelectorCount(6, '[data-group]');
        self::assertSelectorCount(34, '.sheet-complete .sheet section');
        self::assertSelectorCount(3, '.sheet-essential section');
        self::assertSelectorCount(0, 'script:not([src])');
        self::assertStringNotContainsString('progression.json', $page->text());
        $screens = json_decode($page->filter('#catalog')->text(), true, 16, JSON_THROW_ON_ERROR);
        self::assertCount(198, array_merge(...array_column($screens, 'fields')));
        self::assertSame(array_column($screens, 'id'), $page->filter('button[data-screen]')->extract(['data-screen']));
    }

    public function testNoUploadEndpoint(): void
    {
        $browser = self::createClient();
        $browser->request('POST', '/');
        self::assertResponseStatusCodeSame(405);
    }

    public function testRejectDuplicateIds(): void
    {
        $catalog = new ScreenCatalog(dirname(__DIR__).'/data/screens.fr.json');
        $screen = $catalog->screens()[0];
        $fixture = 'data://text/plain;base64,'.base64_encode(json_encode([$screen, $screen], JSON_THROW_ON_ERROR));
        $this->expectException(\UnexpectedValueException::class);
        $this->expectExceptionMessage('en double');
        (new ScreenCatalog($fixture))->screens();
    }
}
