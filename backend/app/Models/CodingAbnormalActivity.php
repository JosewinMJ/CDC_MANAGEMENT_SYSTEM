<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CodingAbnormalActivity extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'detected_date' => 'date:Y-m-d',
            'previous_checked_at' => 'datetime',
        ];
    }

    public function studentProfile(): BelongsTo
    {
        return $this->belongsTo(StudentProfile::class);
    }
}
