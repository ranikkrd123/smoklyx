<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CigaretteLog extends Model
{
    protected $fillable = [
        'user_id',
        'date',
        'count',
        'last_logged_at',
        'smoked_at',
        'trigger_type',
    ];

    protected function casts(): array
    {
        return [
            'date' => 'date',
            'count' => 'integer',
            'last_logged_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
