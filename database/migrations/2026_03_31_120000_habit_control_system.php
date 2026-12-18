<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_settings', function (Blueprint $table) {
            $table->timestamp('focus_locked_until')->nullable()->after('panic_locked_until');
            $table->unsignedTinyInteger('streak_freezes_balance')->default(2)->after('focus_locked_until');
        });

        Schema::create('moods', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('type', 64);
            $table->date('for_date');
            $table->timestamps();

            $table->index(['user_id', 'for_date']);
        });

        Schema::create('reflections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('reflection_date');
            $table->string('feeling', 32)->nullable();
            $table->text('note')->nullable();
            $table->unsignedSmallInteger('cigarettes_count')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'reflection_date']);
        });

        Schema::create('habit_goals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('goal', 512);
            $table->string('status', 32)->default('active');
            $table->date('target_date')->nullable();
            $table->timestamps();

            $table->index(['user_id', 'status']);
        });

        Schema::create('habit_daily_scores', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('score_date');
            $table->unsignedSmallInteger('score');
            $table->json('breakdown')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'score_date']);
        });

        Schema::create('habit_challenges', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('challenge_key', 64);
            $table->date('started_on');
            $table->string('status', 32)->default('active');
            $table->timestamps();

            $table->index(['user_id', 'status']);
        });

        Schema::create('streak_freeze_days', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('frozen_date');
            $table->timestamps();

            $table->unique(['user_id', 'frozen_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('streak_freeze_days');
        Schema::dropIfExists('habit_challenges');
        Schema::dropIfExists('habit_daily_scores');
        Schema::dropIfExists('habit_goals');
        Schema::dropIfExists('reflections');
        Schema::dropIfExists('moods');

        Schema::table('user_settings', function (Blueprint $table) {
            $table->dropColumn(['focus_locked_until', 'streak_freezes_balance']);
        });
    }
};
