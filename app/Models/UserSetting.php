<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserSetting extends Model
{
    protected $fillable = [
        'user_id',
        'daily_limit',
        'price_per_cigarette',
        'quit_mode',
        'panic_locked_until',
        'focus_locked_until',
        'streak_freezes_balance',
        'savings_goal_key',
        'savings_goal_amount',
        'target_gap_minutes',
    ];

    protected function casts(): array
    {
        return [
            'daily_limit' => 'integer',
            'price_per_cigarette' => 'decimal:2',
            'quit_mode' => 'boolean',
            'panic_locked_until' => 'datetime',
            'focus_locked_until' => 'datetime',
            'delay_locked_until' => 'datetime',
            'delay_started_at' => 'datetime',
            'delay_planned_minutes' => 'integer',
            'delay_streak_count' => 'integer',
            'streak_freezes_balance' => 'integer',
            'savings_goal_amount' => 'decimal:2',
            'target_gap_minutes' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
