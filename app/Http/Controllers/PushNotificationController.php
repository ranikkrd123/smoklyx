<?php

namespace App\Http\Controllers;

use App\Models\PushSubscription;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Minishlink\WebPush\Subscription;
use Minishlink\WebPush\WebPush;

class PushNotificationController extends Controller
{
    public function subscribe(Request $request): JsonResponse
    {
        if (! config('webpush.public_key') || ! config('webpush.private_key')) {
            return response()->json(['message' => 'Push is not configured (VAPID keys missing).'], 503);
        }

        $data = $request->validate([
            'endpoint' => ['required', 'string'],
            'keys.p256dh' => ['required', 'string'],
            'keys.auth' => ['required', 'string'],
            'contentEncoding' => ['sometimes', 'nullable', 'string', 'max:32'],
        ]);

        $user = $request->user();
        $endpoint = $data['endpoint'];
        $endpointHash = hash('sha256', $endpoint);

        PushSubscription::query()->updateOrCreate(
            [
                'user_id' => $user->id,
                'endpoint_hash' => $endpointHash,
            ],
            [
                'endpoint' => $endpoint,
                'public_key' => $data['keys']['p256dh'],
                'auth_token' => $data['keys']['auth'],
                'content_encoding' => $data['contentEncoding'] ?? null,
            ]
        );

        return response()->json(['ok' => true]);
    }

    public function send(Request $request): JsonResponse
    {
        if (! config('webpush.public_key') || ! config('webpush.private_key')) {
            return response()->json(['message' => 'Push is not configured (VAPID keys missing).'], 503);
        }

        $data = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'body' => ['required', 'string', 'max:500'],
            'user_ids' => ['sometimes', 'array'],
            'user_ids.*' => ['integer', 'exists:users,id'],
        ]);

        $query = PushSubscription::query();
        if (! empty($data['user_ids'])) {
            $query->whereIn('user_id', $data['user_ids']);
        }

        $subs = $query->get();
        if ($subs->isEmpty()) {
            return response()->json(['sent' => 0, 'message' => 'No subscriptions.']);
        }

        $auth = [
            'VAPID' => [
                'subject' => config('webpush.subject'),
                'publicKey' => config('webpush.public_key'),
                'privateKey' => config('webpush.private_key'),
            ],
        ];

        $webPush = new WebPush($auth);
        $payload = json_encode([
            'title' => $data['title'],
            'body' => $data['body'],
            'icon' => url('/icon-192.png'),
            'badge' => url('/icon-192.png'),
        ], JSON_THROW_ON_ERROR);

        foreach ($subs as $row) {
            $sub = [
                'endpoint' => $row->endpoint,
                'keys' => [
                    'p256dh' => $row->public_key,
                    'auth' => $row->auth_token,
                ],
            ];
            if ($row->content_encoding) {
                $sub['contentEncoding'] = $row->content_encoding;
            }
            $webPush->queueNotification(Subscription::create($sub), $payload);
        }

        $errors = [];
        foreach ($webPush->flush() as $report) {
            if (! $report->isSuccess()) {
                $errors[] = $report->getReason();
            }
        }

        return response()->json([
            'sent' => $subs->count(),
            'failures' => count($errors),
        ]);
    }
}
