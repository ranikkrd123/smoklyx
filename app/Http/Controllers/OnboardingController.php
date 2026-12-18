<?php

namespace App\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class OnboardingController extends Controller
{
    public function complete(Request $request): JsonResponse
    {
        $request->user()->update(['is_onboarded' => true]);

        return response()->json(['ok' => true]);
    }

    public function restart(Request $request): RedirectResponse
    {
        $request->user()->update(['is_onboarded' => false]);

        return redirect()
            ->route('dashboard')
            ->with('status', __('Welcome back! The tour will start on your dashboard.'))
            ->with('onboarding_fresh', true);
    }
}
