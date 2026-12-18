<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('cigarette_logs', function (Blueprint $table) {
            $table->dateTime('last_logged_at')->nullable()->after('count');
            $table->string('trigger_type', 32)->nullable()->after('last_logged_at');
        });

        Schema::create('cigarette_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->dateTime('logged_at');
            $table->string('trigger_type', 32);
            $table->timestamps();

            $table->index(['user_id', 'logged_at']);
        });

        Schema::create('achievements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('badge_name', 64);
            $table->timestamps();

            $table->unique(['user_id', 'badge_name']);
        });

        Schema::create('reduction_plans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('target_days');
            $table->date('started_on');
            $table->unsignedSmallInteger('baseline_count');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['user_id', 'is_active']);
        });

        Schema::table('user_settings', function (Blueprint $table) {
            $table->timestamp('panic_locked_until')->nullable()->after('quit_mode');
            $table->string('savings_goal_key', 32)->nullable()->after('panic_locked_until');
            $table->decimal('savings_goal_amount', 12, 2)->nullable()->after('savings_goal_key');
        });
    }

    public function down(): void
    {
        Schema::table('user_settings', function (Blueprint $table) {
            $table->dropColumn(['panic_locked_until', 'savings_goal_key', 'savings_goal_amount']);
        });

        Schema::dropIfExists('reduction_plans');
        Schema::dropIfExists('achievements');
        Schema::dropIfExists('cigarette_events');

        Schema::table('cigarette_logs', function (Blueprint $table) {
            $table->dropColumn(['last_logged_at', 'trigger_type']);
        });
    }
};
