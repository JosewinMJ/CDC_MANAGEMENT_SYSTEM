<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CodingDailyLog extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'log_date' => 'date:Y-m-d',
        ];
    }

    public function studentProfile(): BelongsTo
    {
        return $this->belongsTo(StudentProfile::class);
    }
}
