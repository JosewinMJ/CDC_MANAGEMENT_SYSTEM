<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CodingWeeklyReport extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'week_ending' => 'date:Y-m-d',
            'target_met' => 'boolean',
        ];
    }

    public function studentProfile(): BelongsTo
    {
        return $this->belongsTo(StudentProfile::class);
    }
}
