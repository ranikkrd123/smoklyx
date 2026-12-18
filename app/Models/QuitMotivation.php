<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QuitMotivation extends Model
{
    protected $fillable = [
        'user_id',
        'statement',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
