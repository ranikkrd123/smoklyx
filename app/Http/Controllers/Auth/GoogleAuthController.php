<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;

class GoogleAuthController extends Controller
{
    public function redirect()
    {
        if (empty(config('services.google.client_id')) || empty(config('services.google.client_secret'))) {
            return redirect()
                ->route('login')
                ->withErrors(['email' => __('Google sign-in is not configured.')]);
        }

        return Socialite::driver('google')->redirect();
    }

    public function callback(): RedirectResponse
    {
        try {
            $googleUser = Socialite::driver('google')->user();
        } catch (\Throwable $e) {
            return redirect()
                ->route('login')
                ->withErrors(['email' => __('Google sign-in failed. Please try again.')]);
        }

        if (! $googleUser->getEmail()) {
            return redirect()
                ->route('login')
                ->withErrors(['email' => __('Your Google account has no email on file.')]);
        }

        $user = User::query()->where('google_id', $googleUser->getId())->first();

        if (! $user) {
            $user = User::query()->where('email', $googleUser->getEmail())->first();
            if ($user) {
                $user->update(['google_id' => $googleUser->getId()]);
            }
        }

        if (! $user) {
            $name = $googleUser->getName()
                ?: ($googleUser->user['given_name'] ?? null)
                ?: Str::before($googleUser->getEmail(), '@');

            $user = User::query()->create([
                'name' => $name,
                'email' => $googleUser->getEmail(),
                'google_id' => $googleUser->getId(),
                'password' => Hash::make(Str::random(40)),
                'role' => User::ROLE_USER,
                'email_verified_at' => now(),
                'is_onboarded' => false,
            ]);

            $user->settings()->create([
                'daily_limit' => 20,
                'price_per_cigarette' => 15,
                'quit_mode' => false,
            ]);

            event(new Registered($user));
        } else {
            $user->settings()->firstOrCreate(
                [],
                [
                    'daily_limit' => 20,
                    'price_per_cigarette' => 15,
                    'quit_mode' => false,
                ]
            );
        }

        if ($user->is_disabled) {
            return redirect()
                ->route('login')
                ->withErrors(['email' => __('This account has been disabled.')]);
        }

        Auth::login($user, true);

        return redirect()->intended(route('dashboard', absolute: false));
    }
}
