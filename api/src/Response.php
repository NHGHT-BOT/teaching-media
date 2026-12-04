<?php

declare(strict_types=1);

namespace App;

final class Response
{
    /**
     * @param array<string, mixed> $data
     * @param array<string, string> $extraHeaders
     */
    public static function json(array $data, int $status = 200, array $extraHeaders = []): never
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('X-Content-Type-Options: nosniff');
        foreach ($extraHeaders as $name => $value) {
            header($name . ': ' . $value);
        }
        echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        exit;
    }
}
