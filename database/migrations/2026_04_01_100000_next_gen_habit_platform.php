<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_settings', function (Blueprint $table) {
            if (! Schema::hasColumn('user_settings', 'delay_locked_until')) {
                $table->timestamp('delay_locked_until')->nullable()->after('focus_locked_until');
            }
            if (! Schema::hasColumn('user_settings', 'delay_started_at')) {
                $table->timestamp('delay_started_at')->nullable()->after('delay_locked_until');
            }
            if (! Schema::hasColumn('user_settings', 'delay_planned_minutes')) {
                $table->unsignedSmallInteger('delay_planned_minutes')->nullable()->after('delay_started_at');
            }
            if (! Schema::hasColumn('user_settings', 'delay_streak_count')) {
                $table->unsignedSmallInteger('delay_streak_count')->default(0)->after('delay_planned_minutes');
            }
        });

        if (! Schema::hasTable('xp_logs')) {
            Schema::create('xp_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->unsignedSmallInteger('amount');
                $table->string('reason', 64);
                $table->json('meta')->nullable();
                $table->timestamps();

                $table->index(['user_id', 'created_at']);
            });
        }

        if (! Schema::hasTable('delay_logs')) {
            Schema::create('delay_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->unsignedSmallInteger('planned_minutes');
                $table->boolean('success')->default(false);
                $table->boolean('broke_voluntary')->default(false);
                $table->timestamps();

                $table->index(['user_id', 'created_at']);
            });
        }

        if (! Schema::hasTable('personal_quit_goals')) {
            Schema::create('personal_quit_goals', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->text('body');
                $table->timestamps();

                $table->unique('user_id');
            });
        }

        if (! Schema::hasTable('habit_review_snapshots')) {
            Schema::create('habit_review_snapshots', function (Blueprint $table) {
                $table->id();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->date('week_start');
                $table->text('summary_json');
                $table->timestamps();

                $table->unique(['user_id', 'week_start']);
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('habit_review_snapshots');
        Schema::dropIfExists('personal_quit_goals');
        Schema::dropIfExists('delay_logs');
        Schema::dropIfExists('xp_logs');

        Schema::table('user_settings', function (Blueprint $table) {
            $table->dropColumn([
                'delay_locked_until',
                'delay_started_at',
                'delay_planned_minutes',
                'delay_streak_count',
            ]);
        });
    }
};
