<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReductionPlan extends Model
{
    protected $fillable = [
        'user_id',
        'target_days',
        'started_on',
        'baseline_count',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'started_on' => 'date',
            'is_active' => 'boolean',
            'target_days' => 'integer',
            'baseline_count' => 'integer',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
