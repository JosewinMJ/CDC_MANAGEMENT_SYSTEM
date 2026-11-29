<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CodingTrackerSetting extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'start_date' => 'date:Y-m-d',
            'last_completed_at' => 'datetime',
        ];
    }

    public static function current(): self
    {
        return self::first() ?? self::create([
            'start_date' => '2026-11-19',
            'weekly_target' => 10,
            'abnormal_jump' => 20,
        ]);
    }
}
