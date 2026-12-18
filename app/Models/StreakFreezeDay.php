<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StreakFreezeDay extends Model
{
    protected $fillable = [
        'user_id',
        'frozen_date',
    ];

    protected function casts(): array
    {
        return [
            'frozen_date' => 'date',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
