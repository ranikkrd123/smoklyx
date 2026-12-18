<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class HabitDailyScore extends Model
{
    protected $fillable = [
        'user_id',
        'score_date',
        'score',
        'breakdown',
    ];

    protected function casts(): array
    {
        return [
            'score_date' => 'date',
            'breakdown' => 'array',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
