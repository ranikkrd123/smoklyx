<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class SuperAdminSeeder extends Seeder
{
    public function run(): void
    {
        $user = User::query()->updateOrCreate(
            ['email' => 'deepakjerry123@gmail.com'],
            [
                'name' => 'Super Admin',
                'password' => Hash::make('Pass!@#1234567890'),
                'role' => User::ROLE_SUPER_ADMIN,
                'is_disabled' => false,
                'email_verified_at' => now(),
            ]
        );

        if (! $user->settings) {
            $user->settings()->create([
                'daily_limit' => 20,
                'price_per_cigarette' => 15,
                'quit_mode' => false,
            ]);
        }
    }
}
