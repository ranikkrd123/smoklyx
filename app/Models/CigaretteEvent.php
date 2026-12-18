<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CigaretteEvent extends Model
{
    protected $fillable = [
        'user_id',
        'logged_at',
        'trigger_type',
        'gap_seconds',
    ];

    protected function casts(): array
    {
        return [
            'logged_at' => 'datetime',
            'gap_seconds' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
