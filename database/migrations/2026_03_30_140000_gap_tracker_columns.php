<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cigarette_logs', function (Blueprint $table) {
            $table->dateTime('smoked_at')->nullable()->after('last_logged_at');
        });

        Schema::table('cigarette_events', function (Blueprint $table) {
            $table->unsignedInteger('gap_seconds')->nullable()->after('trigger_type');
        });

        Schema::table('user_settings', function (Blueprint $table) {
            $table->unsignedSmallInteger('target_gap_minutes')->nullable()->after('savings_goal_amount');
        });
    }

    public function down(): void
    {
        Schema::table('user_settings', function (Blueprint $table) {
            $table->dropColumn('target_gap_minutes');
        });

        Schema::table('cigarette_events', function (Blueprint $table) {
            $table->dropColumn('gap_seconds');
        });

        Schema::table('cigarette_logs', function (Blueprint $table) {
            $table->dropColumn('smoked_at');
        });
    }
};
