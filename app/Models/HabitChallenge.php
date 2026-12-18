<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HabitChallenge extends Model
{
    public const KEY_WEEK_CONTROL = 'week_control';

    public const KEY_MONTH_QUIT = 'month_quit';

    protected $fillable = [
        'user_id',
        'challenge_key',
        'started_on',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'started_on' => 'date',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
