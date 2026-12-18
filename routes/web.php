<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\CigaretteController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\HabitCoachController;
use App\Http\Controllers\LeaderboardController;
use App\Http\Controllers\NextGenController;
use App\Http\Controllers\OnboardingController;
use App\Http\Controllers\PanicController;
use App\Http\Controllers\ProfileController;
use App\Http\Controllers\PushNotificationController;
use App\Http\Controllers\ReductionPlanController;
use App\Http\Controllers\SuperAdminController;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return auth()->check()
        ? redirect()->route('dashboard')
        : view('frontend.index');
})->name('home');

Route::middleware(['auth', 'active'])->group(function () {
    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');
    Route::get('/history', [DashboardController::class, 'history'])->name('history');
    Route::get('/leaderboard', [LeaderboardController::class, 'index'])->name('leaderboard');

    Route::get('/api/dashboard', [DashboardController::class, 'data'])->name('api.dashboard');
    Route::post('/api/cigarettes', [CigaretteController::class, 'store'])->name('api.cigarettes.store');
    Route::patch('/api/settings/limit', [CigaretteController::class, 'updateLimit'])->name('api.settings.limit');
    Route::patch('/api/settings', [CigaretteController::class, 'updateSettings'])->name('api.settings');
    Route::post('/api/reduction-plan', [ReductionPlanController::class, 'store'])->name('api.reduction-plan.store');
    Route::delete('/api/reduction-plan', [ReductionPlanController::class, 'destroy'])->name('api.reduction-plan.destroy');
    Route::post('/api/panic', [PanicController::class, 'engage'])->name('api.panic');

    Route::post('/api/habit/reflection', [HabitCoachController::class, 'reflection'])->name('api.habit.reflection');
    Route::post('/api/habit/streak-freeze', [HabitCoachController::class, 'streakFreeze'])->name('api.habit.streak-freeze');
    Route::post('/api/habit/focus', [HabitCoachController::class, 'focus'])->name('api.habit.focus');
    Route::post('/api/habit/challenge', [HabitCoachController::class, 'challenge'])->name('api.habit.challenge');
    Route::post('/api/habit/goal', [HabitCoachController::class, 'adoptGoal'])->name('api.habit.goal');
    Route::post('/api/habit/goal/{goal}/complete', [HabitCoachController::class, 'completeGoal'])->name('api.habit.goal.complete');
    Route::post('/api/habit/coach', [HabitCoachController::class, 'coach'])->name('api.habit.coach');

    Route::post('/api/nextgen/delay/start', [NextGenController::class, 'delayStart'])->name('api.nextgen.delay.start');
    Route::post('/api/nextgen/delay/complete', [NextGenController::class, 'delayComplete'])->name('api.nextgen.delay.complete');
    Route::post('/api/nextgen/delay/break', [NextGenController::class, 'delayBreak'])->name('api.nextgen.delay.break');
    Route::post('/api/nextgen/personal-goal', [NextGenController::class, 'savePersonalGoal'])->name('api.nextgen.personal-goal');

    Route::post('/onboarding/complete', [OnboardingController::class, 'complete'])->name('onboarding.complete');
    Route::post('/onboarding/restart', [OnboardingController::class, 'restart'])->name('onboarding.restart');

    Route::post('/subscribe', [PushNotificationController::class, 'subscribe'])->name('pwa.subscribe');
    Route::post('/send-notification', [PushNotificationController::class, 'send'])
        ->middleware('role:super_admin')
        ->name('pwa.send-notification');

    Route::get('/profile', [ProfileController::class, 'edit'])->name('profile.edit');
    Route::patch('/profile', [ProfileController::class, 'update'])->name('profile.update');
    Route::delete('/profile', [ProfileController::class, 'destroy'])->name('profile.destroy');

    Route::middleware(['role:admin,super_admin'])->prefix('admin')->name('admin.')->group(function () {
        Route::get('/users', [AdminController::class, 'index'])->name('users');
        Route::get('/users/create', [AdminController::class, 'create'])->name('users.create');
        Route::post('/users', [AdminController::class, 'store'])->name('users.store');
        Route::get('/users/{user}', [AdminController::class, 'show'])->name('users.show');
        Route::get('/users/{user}/edit', [AdminController::class, 'edit'])->name('users.edit');
        Route::patch('/users/{user}', [AdminController::class, 'update'])->name('users.update');
        Route::delete('/users/{user}', [AdminController::class, 'destroy'])->name('users.destroy');
        Route::get('/top-smokers', [AdminController::class, 'topSmokers'])->name('top');
        Route::patch('/users/{user}/limit', [AdminController::class, 'updateUserLimit'])->name('users.limit');
        Route::post('/users/{user}/toggle-disabled', [AdminController::class, 'toggleDisabled'])->name('users.toggle');
    });

    Route::middleware(['role:super_admin'])->prefix('super')->name('super.')->group(function () {
        Route::get('/', [SuperAdminController::class, 'dashboard'])->name('dashboard');
        Route::get('/admins', [SuperAdminController::class, 'admins'])->name('admins');
        Route::post('/admins', [SuperAdminController::class, 'storeAdmin'])->name('admins.store');
        Route::delete('/users/{user}', [SuperAdminController::class, 'destroyUser'])->name('users.destroy');
    });
});

require __DIR__.'/auth.php';
