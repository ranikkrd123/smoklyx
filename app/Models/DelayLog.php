<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DelayLog extends Model
{
    protected $fillable = [
        'user_id',
        'planned_minutes',
        'success',
        'broke_voluntary',
    ];

    protected function casts(): array
    {
        return [
            'success' => 'boolean',
            'broke_voluntary' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
