<?php

use App\Services\DsaTrackerService;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('dsa:sync-nightly', function (DsaTrackerService $tracker) {
    $summary = $tracker->runPass('nightly');
    $this->info("DSA nightly sync completed: checked={$summary['checked']}, ok={$summary['ok']}, newSolves={$summary['newSolves']}, abnormal={$summary['abnormalCount']}");
})->purpose('Run nightly LeetCode DSA tracker update, daily logs, and Sunday weekly report snapshot');

Schedule::command('dsa:sync-nightly')
    ->dailyAt('23:00')
    ->timezone(DsaTrackerService::TZ)
    ->withoutOverlapping();
