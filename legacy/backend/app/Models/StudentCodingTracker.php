<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentCodingTracker extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'last_solved_on' => 'date:Y-m-d',
            'last_checked_at' => 'datetime',
        ];
    }

    public function studentProfile(): BelongsTo
    {
        return $this->belongsTo(StudentProfile::class);
    }
}
