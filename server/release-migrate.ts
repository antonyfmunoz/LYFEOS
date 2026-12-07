import pg from "pg";

const migrations = [
  {
    id: "0009_postgres_sessions",
    sql: `
      CREATE TABLE IF NOT EXISTS "session" (
        "sid" varchar NOT NULL COLLATE "default",
        "sess" json NOT NULL,
        "expire" timestamp(6) NOT NULL,
        CONSTRAINT "session_pkey" PRIMARY KEY ("sid")
      );
      CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");
    `,
  },
  {
    id: "0010_transformation_threads",
    sql: `
      CREATE TABLE IF NOT EXISTS "transformation_threads" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "title" text NOT NULL,
        "focus" text NOT NULL,
        "rationale" text NOT NULL,
        "source_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "starter_missions" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "status" text NOT NULL DEFAULT 'draft',
        "activated_at" timestamp,
        "completed_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "transformation_thread_id" integer REFERENCES "transformation_threads"("id") ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS "transformation_threads_user_created_idx" ON "transformation_threads" ("user_id", "created_at" DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS "transformation_threads_one_active_user_idx" ON "transformation_threads" ("user_id") WHERE "status" = 'active';
      CREATE INDEX IF NOT EXISTS "quests_transformation_thread_idx" ON "quests" ("transformation_thread_id");
    `,
  },
  {
    id: "0011_thread_evidence",
    sql: `
      CREATE TABLE IF NOT EXISTS "transformation_thread_evidence" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "transformation_thread_id" integer NOT NULL REFERENCES "transformation_threads"("id") ON DELETE CASCADE,
        "source_type" text NOT NULL,
        "source_id" text NOT NULL,
        "summary" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "transformation_thread_evidence_source_idx" ON "transformation_thread_evidence" ("transformation_thread_id", "source_type", "source_id");
      CREATE INDEX IF NOT EXISTS "transformation_thread_evidence_user_created_idx" ON "transformation_thread_evidence" ("user_id", "created_at" DESC);
    `,
  },
  {
    id: "0012_skill_progression",
    sql: `
      CREATE TABLE IF NOT EXISTS "skill_nodes" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "transformation_thread_id" integer NOT NULL REFERENCES "transformation_threads"("id") ON DELETE CASCADE,
        "key" text NOT NULL,
        "name" text NOT NULL,
        "description" text NOT NULL,
        "kind" text NOT NULL DEFAULT 'supporting',
        "experience" integer NOT NULL DEFAULT 0,
        "level" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "skill_nodes_thread_key_idx" ON "skill_nodes" ("transformation_thread_id", "key");
      CREATE INDEX IF NOT EXISTS "skill_nodes_user_thread_idx" ON "skill_nodes" ("user_id", "transformation_thread_id");
      CREATE TABLE IF NOT EXISTS "skill_edges" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "source_skill_id" integer NOT NULL REFERENCES "skill_nodes"("id") ON DELETE CASCADE,
        "target_skill_id" integer NOT NULL REFERENCES "skill_nodes"("id") ON DELETE CASCADE,
        "relationship" text NOT NULL DEFAULT 'reinforces',
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "skill_edges_unique_idx" ON "skill_edges" ("source_skill_id", "target_skill_id", "relationship");
      CREATE INDEX IF NOT EXISTS "skill_edges_user_source_idx" ON "skill_edges" ("user_id", "source_skill_id");
      CREATE TABLE IF NOT EXISTS "quest_skill_contributions" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE CASCADE,
        "skill_node_id" integer NOT NULL REFERENCES "skill_nodes"("id") ON DELETE CASCADE,
        "experience_amount" integer NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "quest_skill_contributions_unique_idx" ON "quest_skill_contributions" ("quest_id", "skill_node_id");
      CREATE INDEX IF NOT EXISTS "quest_skill_contributions_user_quest_idx" ON "quest_skill_contributions" ("user_id", "quest_id");
      CREATE TABLE IF NOT EXISTS "skill_progression_events" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "skill_node_id" integer NOT NULL REFERENCES "skill_nodes"("id") ON DELETE CASCADE,
        "quest_id" integer REFERENCES "quests"("id") ON DELETE SET NULL,
        "transformation_thread_id" integer REFERENCES "transformation_threads"("id") ON DELETE SET NULL,
        "source_type" text NOT NULL,
        "experience_delta" integer NOT NULL,
        "evidence_summary" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "skill_progression_events_user_skill_created_idx" ON "skill_progression_events" ("user_id", "skill_node_id", "created_at");
      CREATE INDEX IF NOT EXISTS "skill_progression_events_quest_idx" ON "skill_progression_events" ("quest_id");
    `,
  },
  {
    id: "0013_progression_badges",
    sql: `
      CREATE TABLE IF NOT EXISTS "progression_badge_awards" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "badge_key" text NOT NULL,
        "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "awarded_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "progression_badge_awards_user_key_idx" ON "progression_badge_awards" ("user_id", "badge_key");
      CREATE INDEX IF NOT EXISTS "progression_badge_awards_user_awarded_idx" ON "progression_badge_awards" ("user_id", "awarded_at" DESC);
    `,
  },
  {
    id: "0014_cross_product_sharing",
    sql: `
      CREATE TABLE IF NOT EXISTS "cross_product_sharing_preferences" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
        "ecosystem_sharing_enabled" boolean NOT NULL DEFAULT false,
        "allowed_destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "allowed_purposes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "consented_at" timestamp,
        "revoked_at" timestamp,
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
    `,
  },
  {
    id: "0015_cross_product_work_links",
    sql: `
      CREATE TABLE IF NOT EXISTS "cross_product_work_links" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE CASCADE,
        "work_item_id" uuid NOT NULL,
        "shared_summary" text NOT NULL,
        "destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "cross_product_work_links_quest_work_item_idx" ON "cross_product_work_links" ("quest_id", "work_item_id");
      CREATE INDEX IF NOT EXISTS "cross_product_work_links_user_quest_idx" ON "cross_product_work_links" ("user_id", "quest_id");
    `,
  },
  {
    id: "0016_skill_graph_rules",
    sql: `
      ALTER TABLE "skill_nodes" ADD COLUMN IF NOT EXISTS "unlock_requirements" jsonb NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE "skill_nodes" ADD COLUMN IF NOT EXISTS "mastery_requirements" jsonb NOT NULL DEFAULT '{}'::jsonb;
    `,
  },
  {
    id: "0017_mission_contracts",
    sql: `
      CREATE TABLE IF NOT EXISTS "mission_contracts" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE cascade,
        "purpose" text NOT NULL,
        "expected_output" text NOT NULL,
        "capability_targets" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "prerequisites" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "required_evidence" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "review_mode" text NOT NULL DEFAULT 'self',
        "risk_level" text NOT NULL DEFAULT 'low',
        "stop_conditions" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "escalation_path" text,
        "state" text NOT NULL DEFAULT 'draft',
        "progression_applied_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_contracts_quest_unique_idx" UNIQUE("quest_id")
      );
      CREATE INDEX IF NOT EXISTS "mission_contracts_user_state_idx" ON "mission_contracts" ("user_id", "state");
      CREATE TABLE IF NOT EXISTS "mission_evidence" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "mission_contract_id" integer NOT NULL REFERENCES "mission_contracts"("id") ON DELETE cascade,
        "source_type" text NOT NULL,
        "source_reference" text,
        "summary" text NOT NULL,
        "submitted_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "mission_evidence_contract_submitted_idx" ON "mission_evidence" ("mission_contract_id", "submitted_at");
      CREATE TABLE IF NOT EXISTS "mission_reviews" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "mission_contract_id" integer NOT NULL REFERENCES "mission_contracts"("id") ON DELETE cascade,
        "reviewer_type" text NOT NULL DEFAULT 'self',
        "decision" text NOT NULL,
        "rubric" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "summary" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "mission_reviews_contract_created_idx" ON "mission_reviews" ("mission_contract_id", "created_at");
    `,
  },
  {
    id: "0018_ai_action_records",
    sql: `
      CREATE TABLE IF NOT EXISTS "ai_action_records" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "tool_name" text NOT NULL,
        "risk" text NOT NULL DEFAULT 'low',
        "state" text NOT NULL DEFAULT 'started',
        "input_summary" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "outcome_summary" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "completed_at" timestamp
      );
      CREATE INDEX IF NOT EXISTS "ai_action_records_user_created_idx" ON "ai_action_records" ("user_id", "created_at");
    `,
  },
  {
    id: "0019_personal_capabilities",
    sql: `
      CREATE TABLE IF NOT EXISTS "personal_capabilities" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "key" text NOT NULL,
        "name" text NOT NULL,
        "description" text NOT NULL,
        "experience" integer NOT NULL DEFAULT 0,
        "level" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "personal_capabilities_user_key_idx" UNIQUE("user_id", "key")
      );
      CREATE INDEX IF NOT EXISTS "personal_capabilities_user_experience_idx" ON "personal_capabilities" ("user_id", "experience");
      ALTER TABLE "skill_nodes" ADD COLUMN IF NOT EXISTS "capability_id" integer REFERENCES "personal_capabilities"("id") ON DELETE set null;
      CREATE INDEX IF NOT EXISTS "skill_nodes_capability_idx" ON "skill_nodes" ("capability_id");
      WITH distinct_capabilities AS (
        SELECT DISTINCT ON ("user_id", capability_key)
          "user_id", capability_key, "name", "description"
        FROM (
          SELECT
            "user_id",
            regexp_replace(lower(trim("name")), '[^a-z0-9]+', '-', 'g') AS capability_key,
            "name",
            "description",
            "updated_at"
          FROM "skill_nodes"
        ) normalized
        WHERE capability_key <> ''
        ORDER BY "user_id", capability_key, "updated_at" DESC
      )
      INSERT INTO "personal_capabilities" ("user_id", "key", "name", "description", "experience", "level")
      SELECT "user_id", capability_key, "name", "description", 0, 1
      FROM distinct_capabilities
      ON CONFLICT ("user_id", "key") DO NOTHING;
      UPDATE "skill_nodes" node
      SET "capability_id" = capability."id"
      FROM "personal_capabilities" capability
      WHERE capability."user_id" = node."user_id"
        AND capability."key" = regexp_replace(lower(trim(node."name")), '[^a-z0-9]+', '-', 'g')
        AND node."capability_id" IS NULL;
      UPDATE "personal_capabilities" capability
      SET "experience" = totals.experience, "updated_at" = now()
      FROM (
        SELECT "capability_id", sum("experience")::integer AS experience
        FROM "skill_nodes"
        WHERE "capability_id" IS NOT NULL
        GROUP BY "capability_id"
      ) totals
      WHERE capability."id" = totals."capability_id";
      WITH RECURSIVE level_curve AS (
        SELECT "id", "experience", 1 AS level, "experience" AS remaining, 100 AS threshold
        FROM "personal_capabilities"
        UNION ALL
        SELECT "id", "experience", level + 1, remaining - threshold, floor(threshold * 1.35)::integer
        FROM level_curve
        WHERE remaining >= threshold
      ), resolved_levels AS (
        SELECT DISTINCT ON ("id") "id", level
        FROM level_curve
        ORDER BY "id", level DESC
      )
      UPDATE "personal_capabilities" capability
      SET "level" = resolved_levels.level, "updated_at" = now()
      FROM resolved_levels
      WHERE capability."id" = resolved_levels."id";
    `,
  },
  {
    id: "0020_personal_relationship_intelligence",
    sql: `
      CREATE TABLE IF NOT EXISTS "personal_relationships" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "contact_id" integer NOT NULL UNIQUE REFERENCES "contacts"("id") ON DELETE cascade,
        "relationship_kind" text NOT NULL DEFAULT 'personal',
        "state" text NOT NULL DEFAULT 'active',
        "purpose" text,
        "boundaries" text,
        "desired_cadence" text,
        "private_context" text,
        "sharing_enabled" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "personal_relationships_user_state_idx" ON "personal_relationships" ("user_id", "state");
      CREATE TABLE IF NOT EXISTS "relationship_interactions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "relationship_id" integer NOT NULL REFERENCES "personal_relationships"("id") ON DELETE cascade,
        "occurred_at" timestamp NOT NULL DEFAULT now(),
        "kind" text NOT NULL DEFAULT 'check_in',
        "summary" text NOT NULL,
        "source" text NOT NULL DEFAULT 'self_report',
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "relationship_interactions_relationship_occurred_idx" ON "relationship_interactions" ("relationship_id", "occurred_at" DESC);
      CREATE TABLE IF NOT EXISTS "relationship_commitments" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "relationship_id" integer NOT NULL REFERENCES "personal_relationships"("id") ON DELETE cascade,
        "quest_id" integer REFERENCES "quests"("id") ON DELETE set null,
        "title" text NOT NULL,
        "detail" text,
        "due_date" text,
        "state" text NOT NULL DEFAULT 'open',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "completed_at" timestamp
      );
      CREATE INDEX IF NOT EXISTS "relationship_commitments_relationship_state_idx" ON "relationship_commitments" ("relationship_id", "state");
      CREATE INDEX IF NOT EXISTS "relationship_commitments_quest_idx" ON "relationship_commitments" ("quest_id");
    `,
  },
  {
    id: "0021_evidence_backed_progression",
    sql: `
      ALTER TABLE "mission_contracts" ADD COLUMN IF NOT EXISTS "progression_applied_at" timestamp;
    `,
  },
  {
    id: "0022_backfill_practice_contracts",
    sql: `
      INSERT INTO "mission_contracts" (
        "user_id", "quest_id", "purpose", "expected_output", "capability_targets",
        "prerequisites", "required_evidence", "review_mode", "risk_level", "stop_conditions", "state"
      )
      SELECT DISTINCT
        q."user_id", q."id", 'Practice the skills linked to this mission.',
        'Record what happened while completing ' || q."title" || '.',
        '[]'::jsonb, '[]'::jsonb,
        '["A short observation or artifact showing what happened."]'::jsonb,
        'self', 'low', '[]'::jsonb, 'accepted'
      FROM "quests" q
      INNER JOIN "quest_skill_contributions" c ON c."quest_id" = q."id" AND c."user_id" = q."user_id"
      LEFT JOIN "mission_contracts" contract ON contract."quest_id" = q."id"
      WHERE contract."id" IS NULL;
    `,
  },
  {
    id: "0023_ai_pending_action_approvals",
    sql: `
      CREATE TABLE IF NOT EXISTS "ai_pending_actions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "action_record_id" integer NOT NULL REFERENCES "ai_action_records"("id") ON DELETE cascade,
        "tool_name" text NOT NULL,
        "payload" jsonb NOT NULL,
        "state" text NOT NULL DEFAULT 'pending',
        "expires_at" timestamp NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_pending_actions_action_record_unique_idx" UNIQUE("action_record_id")
      );
      CREATE INDEX IF NOT EXISTS "ai_pending_actions_user_state_idx" ON "ai_pending_actions" ("user_id", "state", "created_at");
    `,
  },
  {
    id: "0024_skill_edge_weights",
    sql: `
      ALTER TABLE "skill_edges" ADD COLUMN IF NOT EXISTS "influence_weight" integer NOT NULL DEFAULT 1;
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'skill_edges_influence_weight_range'
            AND conrelid = 'skill_edges'::regclass
        ) THEN
          ALTER TABLE "skill_edges" ADD CONSTRAINT "skill_edges_influence_weight_range" CHECK ("influence_weight" BETWEEN 1 AND 3);
        END IF;
      END $$;
    `,
  },
  {
    id: "0025_ai_context_preferences",
    sql: `
      ALTER TABLE "user_profile" ADD COLUMN IF NOT EXISTS "ai_context_preferences" jsonb NOT NULL DEFAULT '{"planning":true,"identity":false,"dailyState":false,"conversationHistory":false}'::jsonb;
    `,
  },
  {
    id: "0026_mission_deferrals",
    sql: `
      CREATE TABLE IF NOT EXISTS "mission_deferrals" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE cascade,
        "previous_due_date" text,
        "deferred_to_date" text NOT NULL,
        "reason" text,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "mission_deferrals_user_quest_created_idx"
        ON "mission_deferrals" ("user_id", "quest_id", "created_at");
    `,
  },
  {
    id: "0027_mission_dependencies",
    sql: `
      CREATE TABLE IF NOT EXISTS "mission_dependencies" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "dependent_quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE cascade,
        "prerequisite_quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE cascade,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_dependencies_unique_idx" UNIQUE("dependent_quest_id", "prerequisite_quest_id"),
        CONSTRAINT "mission_dependencies_no_self_reference" CHECK("dependent_quest_id" <> "prerequisite_quest_id")
      );
      CREATE INDEX IF NOT EXISTS "mission_dependencies_user_dependent_idx"
        ON "mission_dependencies" ("user_id", "dependent_quest_id");
    `,
  },
  {
    id: "0028_mission_evidence_confidence",
    sql: `
      ALTER TABLE "mission_evidence"
        ADD COLUMN IF NOT EXISTS "confidence" text NOT NULL DEFAULT 'self_reported';
    `,
  },
  {
    id: "0029_health_fitness_foundation",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_profiles" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "weight_unit" text NOT NULL DEFAULT 'kg',
        "height_unit" text NOT NULL DEFAULT 'cm',
        "energy_unit" text NOT NULL DEFAULT 'kcal',
        "volume_unit" text NOT NULL DEFAULT 'ml',
        "height_value" real,
        "planning_context_enabled" boolean NOT NULL DEFAULT false,
        "ai_context_enabled" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_profiles_user_unique" UNIQUE("user_id")
      );
      CREATE TABLE IF NOT EXISTS "health_targets" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "kind" text NOT NULL, "target_value" real NOT NULL, "unit" text NOT NULL,
        "effective_from" date NOT NULL, "effective_to" date, "source" text NOT NULL DEFAULT 'user',
        "calculation_version" text, "note" text,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "health_targets_user_kind_date_idx" ON "health_targets" ("user_id", "kind", "effective_from");
      CREATE TABLE IF NOT EXISTS "body_measurements" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "metric" text NOT NULL, "value" real NOT NULL, "unit" text NOT NULL, "observed_at" date NOT NULL,
        "source" text NOT NULL DEFAULT 'manual', "note" text,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "body_measurements_user_metric_date_idx" ON "body_measurements" ("user_id", "metric", "observed_at");
      CREATE TABLE IF NOT EXISTS "hydration_entries" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "volume_ml" integer NOT NULL CHECK ("volume_ml" > 0), "occurred_at" timestamp NOT NULL DEFAULT now(),
        "source" text NOT NULL DEFAULT 'manual', "note" text, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "hydration_entries_user_occurred_idx" ON "hydration_entries" ("user_id", "occurred_at");
    `,
  },
  {
    id: "0030_nutrition_diary",
    sql: `
      CREATE TABLE IF NOT EXISTS "nutrition_foods" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "brand" text, "barcode" text, "source" text NOT NULL DEFAULT 'manual',
        "serving_size_grams" real NOT NULL DEFAULT 100, "note" text,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "nutrition_foods_user_name_idx" ON "nutrition_foods" ("user_id", "name");
      CREATE TABLE IF NOT EXISTS "nutrition_food_nutrients" (
        "id" serial PRIMARY KEY NOT NULL, "food_id" integer NOT NULL REFERENCES "nutrition_foods"("id") ON DELETE cascade,
        "nutrient_key" text NOT NULL, "amount_per_100g" real NOT NULL, "unit" text NOT NULL,
        "source" text NOT NULL DEFAULT 'manual', CONSTRAINT "nutrition_food_nutrients_unique_idx" UNIQUE("food_id", "nutrient_key")
      );
      CREATE TABLE IF NOT EXISTS "nutrition_diary_entries" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "food_id" integer NOT NULL REFERENCES "nutrition_foods"("id") ON DELETE cascade,
        "serving_grams" real NOT NULL CHECK ("serving_grams" > 0), "meal_slot" text NOT NULL DEFAULT 'other',
        "occurred_at" timestamp NOT NULL DEFAULT now(), "note" text, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "nutrition_diary_entries_user_occurred_idx" ON "nutrition_diary_entries" ("user_id", "occurred_at");
    `,
  },
  {
    id: "0031_workout_ledger",
    sql: `
      CREATE TABLE IF NOT EXISTS "workouts" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "activity_type" text NOT NULL, "duration_minutes" integer, "perceived_exertion" integer,
        "occurred_at" timestamp NOT NULL DEFAULT now(), "source" text NOT NULL DEFAULT 'manual', "note" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workouts_duration_positive" CHECK ("duration_minutes" IS NULL OR "duration_minutes" > 0),
        CONSTRAINT "workouts_rpe_range" CHECK ("perceived_exertion" IS NULL OR "perceived_exertion" BETWEEN 1 AND 10)
      );
      CREATE INDEX IF NOT EXISTS "workouts_user_occurred_idx" ON "workouts" ("user_id", "occurred_at");
      CREATE TABLE IF NOT EXISTS "workout_exercises" (
        "id" serial PRIMARY KEY NOT NULL, "workout_id" integer NOT NULL REFERENCES "workouts"("id") ON DELETE cascade,
        "name" text NOT NULL, "sets" integer, "reps" integer, "load_value" real, "load_unit" text,
        "distance_meters" real, "duration_seconds" integer, "sort_order" integer NOT NULL DEFAULT 0, "note" text
      );
    `,
  },
  {
    id: "0032_nutrition_recipes",
    sql: `
      CREATE TABLE IF NOT EXISTS "nutrition_recipes" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "servings" real NOT NULL DEFAULT 1 CHECK ("servings" > 0), "note" text,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "nutrition_recipes_user_name_idx" ON "nutrition_recipes" ("user_id", "name");
      CREATE TABLE IF NOT EXISTS "nutrition_recipe_ingredients" (
        "id" serial PRIMARY KEY NOT NULL, "recipe_id" integer NOT NULL REFERENCES "nutrition_recipes"("id") ON DELETE cascade,
        "food_id" integer NOT NULL REFERENCES "nutrition_foods"("id") ON DELETE restrict,
        "grams" real NOT NULL CHECK ("grams" > 0), "sort_order" integer NOT NULL DEFAULT 0,
        CONSTRAINT "nutrition_recipe_ingredients_unique_idx" UNIQUE("recipe_id", "food_id")
      );
    `,
  },
  {
    id: "0033_supplement_entries",
    sql: `
      CREATE TABLE IF NOT EXISTS "supplement_entries" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "amount" real, "unit" text, "occurred_at" timestamp NOT NULL DEFAULT now(),
        "source" text NOT NULL DEFAULT 'manual', "note" text, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "supplement_entries_user_occurred_idx" ON "supplement_entries" ("user_id", "occurred_at");
    `,
  },
  {
    id: "0034_fasting_windows",
    sql: `
      CREATE TABLE IF NOT EXISTS "fasting_windows" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "started_at" timestamp NOT NULL, "ended_at" timestamp, "note" text,
        "source" text NOT NULL DEFAULT 'manual', "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "fasting_windows_time_order" CHECK ("ended_at" IS NULL OR "ended_at" >= "started_at")
      );
      CREATE INDEX IF NOT EXISTS "fasting_windows_user_started_idx" ON "fasting_windows" ("user_id", "started_at");
    `,
  },
  {
    id: "0035_body_context_and_recovery",
    sql: `
      ALTER TABLE "health_profiles" ADD COLUMN IF NOT EXISTS "body_type" text;
      ALTER TABLE "health_profiles" ADD COLUMN IF NOT EXISTS "training_experience" text;
      CREATE TABLE IF NOT EXISTS "recovery_activities" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "activity_type" text NOT NULL, "duration_minutes" integer, "perceived_effect" integer,
        "occurred_at" timestamp NOT NULL DEFAULT now(), "source" text NOT NULL DEFAULT 'manual', "note" text, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "recovery_activities_duration_positive" CHECK ("duration_minutes" IS NULL OR "duration_minutes" > 0),
        CONSTRAINT "recovery_activities_effect_range" CHECK ("perceived_effect" IS NULL OR "perceived_effect" BETWEEN 1 AND 5)
      );
      CREATE INDEX IF NOT EXISTS "recovery_activities_user_occurred_idx" ON "recovery_activities" ("user_id", "occurred_at");
    `,
  },
  {
    id: "0036_health_observations",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_observations" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "category" text NOT NULL, "metric_key" text NOT NULL, "display_name" text NOT NULL, "value" real NOT NULL, "unit" text NOT NULL,
        "method" text, "source" text NOT NULL DEFAULT 'manual', "observed_at" timestamp NOT NULL,
        "lab_name" text, "reference_low" real, "reference_high" real, "reference_unit" text, "note" text, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "health_observations_user_category_metric_date_idx" ON "health_observations" ("user_id", "category", "metric_key", "observed_at");
    `,
  },
  {
    id: "0037_workout_sets",
    sql: `
      CREATE TABLE IF NOT EXISTS "workout_sets" (
        "id" serial PRIMARY KEY NOT NULL, "workout_exercise_id" integer NOT NULL REFERENCES "workout_exercises"("id") ON DELETE cascade,
        "set_order" integer NOT NULL DEFAULT 0, "reps" integer, "load_value" real, "load_unit" text,
        "distance_meters" real, "duration_seconds" integer, "perceived_exertion" integer, "reps_in_reserve" integer,
        "completed" boolean NOT NULL DEFAULT true, "note" text, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workout_sets_reps_positive" CHECK ("reps" IS NULL OR "reps" > 0),
        CONSTRAINT "workout_sets_load_positive" CHECK ("load_value" IS NULL OR "load_value" > 0),
        CONSTRAINT "workout_sets_distance_positive" CHECK ("distance_meters" IS NULL OR "distance_meters" > 0),
        CONSTRAINT "workout_sets_duration_positive" CHECK ("duration_seconds" IS NULL OR "duration_seconds" > 0),
        CONSTRAINT "workout_sets_rpe_range" CHECK ("perceived_exertion" IS NULL OR "perceived_exertion" BETWEEN 1 AND 10),
        CONSTRAINT "workout_sets_rir_range" CHECK ("reps_in_reserve" IS NULL OR "reps_in_reserve" BETWEEN 0 AND 20)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "workout_sets_exercise_order_unique_idx" ON "workout_sets" ("workout_exercise_id", "set_order");
    `,
  },
  {
    id: "0038_workout_templates",
    sql: `
      CREATE TABLE IF NOT EXISTS "workout_templates" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "activity_type" text NOT NULL, "exercise_blueprint" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "workout_templates_user_name_idx" ON "workout_templates" ("user_id", "name");
    `,
  },
  {
    id: "0039_ingredient_scanner_foundation",
    sql: `
      CREATE TABLE IF NOT EXISTS "ingredient_scans" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "capture_method" text NOT NULL DEFAULT 'manual_label', "barcode" text, "product_name" text,
        "raw_ingredients_text" text NOT NULL, "parse_version" text NOT NULL DEFAULT 'v1', "status" text NOT NULL DEFAULT 'reviewed', "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ingredient_scans_capture_method_valid" CHECK ("capture_method" IN ('manual_label', 'barcode', 'photo_ocr')),
        CONSTRAINT "ingredient_scans_status_valid" CHECK ("status" IN ('reviewed', 'unresolved'))
      );
      CREATE INDEX IF NOT EXISTS "ingredient_scans_user_created_idx" ON "ingredient_scans" ("user_id", "created_at");
      CREATE TABLE IF NOT EXISTS "ingredient_scan_items" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "scan_id" integer NOT NULL REFERENCES "ingredient_scans"("id") ON DELETE cascade,
        "raw_name" text NOT NULL, "normalized_key" text NOT NULL, "source_order" integer NOT NULL,
        "classification" text NOT NULL DEFAULT 'unknown', "reason" text, "evidence_title" text, "evidence_url" text,
        "evidence_strength" text NOT NULL DEFAULT 'unverified', "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ingredient_scan_items_classification_valid" CHECK ("classification" IN ('unknown', 'label_fact', 'preference_match', 'regulatory_notice')),
        CONSTRAINT "ingredient_scan_items_evidence_strength_valid" CHECK ("evidence_strength" IN ('unverified', 'source_supplied', 'curated'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "ingredient_scan_items_scan_order_unique_idx" ON "ingredient_scan_items" ("scan_id", "source_order");
      CREATE INDEX IF NOT EXISTS "ingredient_scan_items_user_normalized_idx" ON "ingredient_scan_items" ("user_id", "normalized_key");
    `,
  },
  {
    id: "0040_ingredient_preference_rules",
    sql: `
      CREATE TABLE IF NOT EXISTS "ingredient_preference_rules" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "display_name" text NOT NULL, "normalized_key" text NOT NULL, "preference_type" text NOT NULL,
        "note" text, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ingredient_preference_rules_type_valid" CHECK ("preference_type" IN ('avoid', 'limit', 'watch'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "ingredient_preference_rules_user_key_unique_idx" ON "ingredient_preference_rules" ("user_id", "normalized_key");
    `,
  },
  {
    id: "0041_nutrition_input_units",
    sql: `
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "input_quantity" real;
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "input_unit" text;
    `,
  },
  {
    id: "0042_recovery_activity_details",
    sql: `
      ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "custom_label" text;
      ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "intensity" integer;
    `,
  },
  {
    id: "0043_nutrition_diary_snapshots",
    sql: `
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "nutrient_snapshot" jsonb NOT NULL DEFAULT '[]'::jsonb;
      UPDATE "nutrition_diary_entries" AS entry
      SET "nutrient_snapshot" = COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'nutrientKey', nutrient."nutrient_key", 'amountPer100g', nutrient."amount_per_100g", 'unit', nutrient."unit" -- gitleaks:allow
        ) ORDER BY nutrient."nutrient_key")
        FROM "nutrition_food_nutrients" AS nutrient WHERE nutrient."food_id" = entry."food_id"
      ), '[]'::jsonb)
      WHERE entry."nutrient_snapshot" = '[]'::jsonb;
    `,
  },
  {
    id: "0044_nutrition_food_favorites",
    sql: `ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "favorite" boolean NOT NULL DEFAULT false;`,
  },
  {
    id: "0045_sleep_reflection",
    sql: `
      ALTER TABLE "user_daily_logs" ADD COLUMN IF NOT EXISTS "sleep_quality" integer;
      ALTER TABLE "user_daily_logs" ADD COLUMN IF NOT EXISTS "sleep_note" text;
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_daily_logs_sleep_quality_valid') THEN
          ALTER TABLE "user_daily_logs" ADD CONSTRAINT "user_daily_logs_sleep_quality_valid"
            CHECK ("sleep_quality" IS NULL OR "sleep_quality" BETWEEN 1 AND 5);
        END IF;
      END $$;
    `,
  },
  {
    id: "0046_sleep_naps",
    sql: `
      CREATE TABLE IF NOT EXISTS "sleep_naps" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "date" date NOT NULL, "start_time" text NOT NULL, "end_time" text NOT NULL,
        "sleep_quality" integer, "note" text, "source" text NOT NULL DEFAULT 'manual',
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "sleep_naps_quality_valid" CHECK ("sleep_quality" IS NULL OR "sleep_quality" BETWEEN 1 AND 5)
      );
      CREATE INDEX IF NOT EXISTS "sleep_naps_user_date_idx" ON "sleep_naps" ("user_id", "date");
    `,
  },
  {
    id: "0047_recovery_activity_tags",
    sql: `ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "tags" jsonb NOT NULL DEFAULT '[]'::jsonb;`,
  },
  {
    id: "0048_exercise_definitions",
    sql: `
      CREATE TABLE IF NOT EXISTS "exercise_definitions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "category" text, "equipment" text,
        "primary_muscles" jsonb NOT NULL DEFAULT '[]'::jsonb, "secondary_muscles" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "instructions" text, "source" text NOT NULL DEFAULT 'user_custom', "source_version" text,
        "archived_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "exercise_definitions_user_name_unique_idx" ON "exercise_definitions" ("user_id", "name") WHERE "user_id" IS NOT NULL;
      CREATE INDEX IF NOT EXISTS "exercise_definitions_name_idx" ON "exercise_definitions" ("name");
    `,
  },
  {
    id: "0049_workout_programs",
    sql: `
      CREATE TABLE IF NOT EXISTS "workout_programs" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "note" text, "archived_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS "workout_program_sessions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "program_id" integer NOT NULL REFERENCES "workout_programs"("id") ON DELETE cascade,
        "template_id" integer REFERENCES "workout_templates"("id") ON DELETE SET NULL,
        "completed_workout_id" integer REFERENCES "workouts"("id") ON DELETE SET NULL,
        "title" text NOT NULL, "scheduled_date" date NOT NULL, "status" text NOT NULL DEFAULT 'planned', "note" text,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workout_program_sessions_status_valid" CHECK ("status" IN ('planned', 'skipped', 'completed')),
        CONSTRAINT "workout_program_sessions_completion_valid" CHECK ("status" <> 'completed' OR "completed_workout_id" IS NOT NULL)
      );
      CREATE INDEX IF NOT EXISTS "workout_programs_user_idx" ON "workout_programs" ("user_id", "updated_at");
      CREATE INDEX IF NOT EXISTS "workout_program_sessions_user_date_idx" ON "workout_program_sessions" ("user_id", "scheduled_date");
    `,
  },
  {
    id: "0050_workout_cardio_details",
    sql: `
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "moving_time_seconds" integer;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "elevation_gain_meters" real;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "average_heart_rate_bpm" integer;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "max_heart_rate_bpm" integer;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "heart_rate_source" text;
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workouts_cardio_details_valid') THEN
          ALTER TABLE "workouts" ADD CONSTRAINT "workouts_cardio_details_valid" CHECK (
            ("moving_time_seconds" IS NULL OR "moving_time_seconds" > 0) AND
            ("elevation_gain_meters" IS NULL OR "elevation_gain_meters" >= 0) AND
            ("average_heart_rate_bpm" IS NULL OR "average_heart_rate_bpm" BETWEEN 20 AND 260) AND
            ("max_heart_rate_bpm" IS NULL OR "max_heart_rate_bpm" BETWEEN 20 AND 260) AND
            ("average_heart_rate_bpm" IS NULL OR "max_heart_rate_bpm" IS NULL OR "max_heart_rate_bpm" >= "average_heart_rate_bpm") AND
            ("heart_rate_source" IS NULL OR "heart_rate_source" IN ('manual', 'device', 'imported'))
          );
        END IF;
      END $$;
    `,
  },
  {
    id: "0051_supplement_schedules",
    sql: `
      CREATE TABLE IF NOT EXISTS "supplement_schedules" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "amount" real, "unit" text, "cadence" text NOT NULL DEFAULT 'daily',
        "weekdays" jsonb NOT NULL DEFAULT '[]'::jsonb, "time_of_day" text, "active" boolean NOT NULL DEFAULT true,
        "note" text, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "supplement_schedules_cadence_valid" CHECK ("cadence" IN ('daily', 'specific_days', 'as_needed'))
      );
      CREATE TABLE IF NOT EXISTS "supplement_schedule_events" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "schedule_id" integer NOT NULL REFERENCES "supplement_schedules"("id") ON DELETE cascade,
        "date" date NOT NULL, "status" text NOT NULL,
        "supplement_entry_id" integer REFERENCES "supplement_entries"("id") ON DELETE SET NULL,
        "note" text, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "supplement_schedule_events_status_valid" CHECK ("status" IN ('taken', 'skipped'))
      );
      CREATE INDEX IF NOT EXISTS "supplement_schedules_user_idx" ON "supplement_schedules" ("user_id", "active");
      CREATE UNIQUE INDEX IF NOT EXISTS "supplement_schedule_events_schedule_date_unique_idx" ON "supplement_schedule_events" ("schedule_id", "date");
    `,
  },
  {
    id: "0052_nutrition_meal_plans",
    sql: `
      CREATE TABLE IF NOT EXISTS "nutrition_meal_plans" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "start_date" date NOT NULL, "end_date" date NOT NULL, "status" text NOT NULL DEFAULT 'active',
        "note" text, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "nutrition_meal_plans_dates_valid" CHECK ("end_date" >= "start_date"),
        CONSTRAINT "nutrition_meal_plans_status_valid" CHECK ("status" IN ('active', 'archived'))
      );
      CREATE TABLE IF NOT EXISTS "nutrition_meal_plan_entries" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "plan_id" integer NOT NULL REFERENCES "nutrition_meal_plans"("id") ON DELETE cascade,
        "scheduled_date" date NOT NULL, "meal_slot" text NOT NULL,
        "food_id" integer REFERENCES "nutrition_foods"("id") ON DELETE restrict,
        "recipe_id" integer REFERENCES "nutrition_recipes"("id") ON DELETE restrict,
        "quantity" real NOT NULL, "input_unit" text NOT NULL, "status" text NOT NULL DEFAULT 'planned',
        "logged_diary_entry_ids" jsonb NOT NULL DEFAULT '[]'::jsonb, "note" text,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "nutrition_meal_plan_entries_source_valid" CHECK (("food_id" IS NOT NULL) <> ("recipe_id" IS NOT NULL)),
        CONSTRAINT "nutrition_meal_plan_entries_quantity_valid" CHECK ("quantity" > 0),
        CONSTRAINT "nutrition_meal_plan_entries_unit_valid" CHECK ("input_unit" IN ('g', 'serving', 'recipe_serving')),
        CONSTRAINT "nutrition_meal_plan_entries_status_valid" CHECK ("status" IN ('planned', 'logged', 'skipped'))
      );
      CREATE INDEX IF NOT EXISTS "nutrition_meal_plans_user_date_idx" ON "nutrition_meal_plans" ("user_id", "start_date");
      CREATE INDEX IF NOT EXISTS "nutrition_meal_plan_entries_user_date_idx" ON "nutrition_meal_plan_entries" ("user_id", "scheduled_date");
    `,
  },
  {
    id: "0053_nutrition_portions",
    sql: `
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "density_grams_per_ml" real;
      CREATE TABLE IF NOT EXISTS "nutrition_food_portions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "food_id" integer NOT NULL REFERENCES "nutrition_foods"("id") ON DELETE cascade,
        "label" text NOT NULL, "grams_per_unit" real NOT NULL, "source" text NOT NULL DEFAULT 'manual',
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "nutrition_food_portions_grams_valid" CHECK ("grams_per_unit" > 0)
      );
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "input_portion_id" integer REFERENCES "nutrition_food_portions"("id") ON DELETE SET NULL;
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "input_unit_label" text;
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "input_grams_per_unit" real;
      ALTER TABLE "nutrition_meal_plan_entries" ADD COLUMN IF NOT EXISTS "input_portion_id" integer REFERENCES "nutrition_food_portions"("id") ON DELETE SET NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "nutrition_food_portions_food_label_unique_idx" ON "nutrition_food_portions" ("food_id", "label");
      CREATE INDEX IF NOT EXISTS "nutrition_food_portions_user_idx" ON "nutrition_food_portions" ("user_id", "food_id");
    `,
  },
  {
    id: "0054_health_target_schedules",
    sql: `
      ALTER TABLE "health_targets" ADD COLUMN IF NOT EXISTS "weekdays" jsonb NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE "health_targets" ADD COLUMN IF NOT EXISTS "rationale" text;
      ALTER TABLE "health_targets" ADD COLUMN IF NOT EXISTS "method_id" text;
      ALTER TABLE "health_targets" ADD COLUMN IF NOT EXISTS "method_version" text;
    `,
  },
  {
    id: "0055_nutrition_recipe_revisions",
    sql: `
      ALTER TABLE "nutrition_recipes" ADD COLUMN IF NOT EXISTS "folder" text;
      CREATE TABLE IF NOT EXISTS "nutrition_recipe_revisions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "recipe_id" integer NOT NULL REFERENCES "nutrition_recipes"("id") ON DELETE cascade,
        "revision_number" integer NOT NULL, "name" text NOT NULL, "servings" real NOT NULL, "folder" text, "note" text,
        "ingredients_snapshot" jsonb NOT NULL DEFAULT '[]'::jsonb, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "nutrition_recipe_revisions_number_unique_idx" ON "nutrition_recipe_revisions" ("recipe_id", "revision_number");
      CREATE INDEX IF NOT EXISTS "nutrition_recipe_revisions_user_idx" ON "nutrition_recipe_revisions" ("user_id", "recipe_id");
    `,
  },
  {
    id: "0056_health_mutation_integrity",
    sql: `
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      CREATE TABLE IF NOT EXISTS "health_deletion_receipts" (
        "id" uuid PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "resource_type" text NOT NULL, "resource_snapshot" jsonb NOT NULL, "expires_at" timestamp NOT NULL,
        "restored_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_deletion_receipts_type_valid" CHECK ("resource_type" IN ('nutrition_diary_entry', 'workout'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "nutrition_diary_entries_user_mutation_unique_idx" ON "nutrition_diary_entries" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "workouts_user_mutation_unique_idx" ON "workouts" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
      CREATE INDEX IF NOT EXISTS "health_deletion_receipts_user_expiry_idx" ON "health_deletion_receipts" ("user_id", "expires_at");
    `,
  },
  {
    id: "0057_workout_planning_analytics",
    sql: `
      ALTER TABLE "workout_templates" ADD COLUMN IF NOT EXISTS "folder" text;
      ALTER TABLE "workout_templates" ADD COLUMN IF NOT EXISTS "note" text;
      CREATE TABLE IF NOT EXISTS "workout_template_revisions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "template_id" integer NOT NULL REFERENCES "workout_templates"("id") ON DELETE cascade, "revision_number" integer NOT NULL,
        "name" text NOT NULL, "activity_type" text NOT NULL, "folder" text, "note" text, "exercise_blueprint" jsonb NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(), CONSTRAINT "workout_template_revisions_number_unique_idx" UNIQUE("template_id", "revision_number")
      );
      CREATE INDEX IF NOT EXISTS "workout_template_revisions_user_idx" ON "workout_template_revisions" ("user_id", "template_id");
      INSERT INTO "workout_template_revisions" ("user_id", "template_id", "revision_number", "name", "activity_type", "folder", "note", "exercise_blueprint")
      SELECT template."user_id", template."id", 1, template."name", template."activity_type", template."folder", template."note", template."exercise_blueprint"
      FROM "workout_templates" template
      WHERE NOT EXISTS (SELECT 1 FROM "workout_template_revisions" revision WHERE revision."template_id" = template."id");
      ALTER TABLE "workout_program_sessions" ADD COLUMN IF NOT EXISTS "original_template_id" integer REFERENCES "workout_templates"("id") ON DELETE set null;
      ALTER TABLE "workout_program_sessions" ADD COLUMN IF NOT EXISTS "substitution_reason" text;
      ALTER TABLE "workout_program_sessions" ADD COLUMN IF NOT EXISTS "substituted_at" timestamp;
      ALTER TABLE "workout_program_sessions" ADD COLUMN IF NOT EXISTS "recurrence_group_id" uuid;
      ALTER TABLE "workout_program_sessions" ADD COLUMN IF NOT EXISTS "recurrence_index" integer;
      UPDATE "workout_program_sessions" SET "original_template_id" = "template_id" WHERE "original_template_id" IS NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "workout_program_sessions_recurrence_unique_idx" ON "workout_program_sessions" ("user_id", "recurrence_group_id", "recurrence_index") WHERE "recurrence_group_id" IS NOT NULL;
      CREATE TABLE IF NOT EXISTS "heart_rate_zone_profiles" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "source" text NOT NULL DEFAULT 'user', "method_id" text, "method_version" text, "zones" jsonb NOT NULL,
        "active" boolean NOT NULL DEFAULT true, "note" text, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "heart_rate_zone_profiles_source_valid" CHECK ("source" IN ('user', 'professional'))
      );
      CREATE INDEX IF NOT EXISTS "heart_rate_zone_profiles_user_idx" ON "heart_rate_zone_profiles" ("user_id", "updated_at");
      CREATE UNIQUE INDEX IF NOT EXISTS "heart_rate_zone_profiles_one_active_idx" ON "heart_rate_zone_profiles" ("user_id") WHERE "active" = true;
    `,
  },
  {
    id: "0058_health_tracking_provenance",
    sql: `
      ALTER TABLE "hydration_entries" ADD COLUMN IF NOT EXISTS "input_quantity" real;
      ALTER TABLE "hydration_entries" ADD COLUMN IF NOT EXISTS "input_unit" text;
      ALTER TABLE "hydration_entries" ADD COLUMN IF NOT EXISTS "input_ml_per_unit" real;
      UPDATE "hydration_entries" SET "input_quantity" = "volume_ml", "input_unit" = 'ml', "input_ml_per_unit" = 1 WHERE "input_quantity" IS NULL;
      CREATE TABLE IF NOT EXISTS "recovery_routines" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "activity_type" text NOT NULL, "custom_label" text, "duration_minutes" integer, "intensity" integer,
        "cadence" text NOT NULL DEFAULT 'daily', "weekdays" jsonb NOT NULL DEFAULT '[]'::jsonb, "time_of_day" text,
        "reminder_enabled" boolean NOT NULL DEFAULT false, "tags" jsonb NOT NULL DEFAULT '[]'::jsonb, "note" text,
        "active" boolean NOT NULL DEFAULT true, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "recovery_routines_cadence_valid" CHECK ("cadence" IN ('daily', 'specific_days', 'as_needed'))
      );
      CREATE INDEX IF NOT EXISTS "recovery_routines_user_active_idx" ON "recovery_routines" ("user_id", "active");
      ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "routine_id" integer REFERENCES "recovery_routines"("id") ON DELETE set null;
      CREATE TABLE IF NOT EXISTS "health_metric_definitions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "metric_key" text NOT NULL, "display_name" text NOT NULL, "category" text NOT NULL, "canonical_unit" text NOT NULL,
        "definition_source" text NOT NULL DEFAULT 'user', "source_url" text, "version" text NOT NULL, "valid_min" real, "valid_max" real,
        "active" boolean NOT NULL DEFAULT true, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_metric_definitions_key_version_unique_idx" UNIQUE("user_id", "metric_key", "version")
      );
      CREATE INDEX IF NOT EXISTS "health_metric_definitions_user_active_idx" ON "health_metric_definitions" ("user_id", "active");
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "metric_definition_id" integer REFERENCES "health_metric_definitions"("id") ON DELETE set null;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "definition_version" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "method_version" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "source_record_id" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "device_name" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "imported_at" timestamp;
      CREATE UNIQUE INDEX IF NOT EXISTS "health_observations_user_source_record_unique_idx" ON "health_observations" ("user_id", "source", "source_record_id") WHERE "source_record_id" IS NOT NULL;
    `,
  },
  {
    id: "0059_health_data_rights_audit",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_data_rights_audit" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "action" text NOT NULL,
        "scope" text NOT NULL,
        "details" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_data_rights_audit_action_valid" CHECK ("action" IN ('exported', 'preferences_updated', 'health_data_deleted'))
      );
      CREATE INDEX IF NOT EXISTS "health_data_rights_audit_user_created_idx" ON "health_data_rights_audit" ("user_id", "created_at");
    `,
  },
  {
    id: "0060_health_progression_ledger",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_progression_events" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "event_key" text NOT NULL, "rule_key" text NOT NULL, "evidence_date" date NOT NULL, "xp_delta" integer NOT NULL,
        "action" text NOT NULL, "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "reversal_of_id" integer REFERENCES "health_progression_events"("id") ON DELETE restrict, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_progression_events_action_valid" CHECK ("action" IN ('earned', 'reversed')),
        CONSTRAINT "health_progression_events_user_key_unique_idx" UNIQUE("user_id", "event_key")
      );
      CREATE INDEX IF NOT EXISTS "health_progression_events_user_created_idx" ON "health_progression_events" ("user_id", "created_at");
      CREATE TABLE IF NOT EXISTS "health_badge_events" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "event_key" text NOT NULL, "badge_key" text NOT NULL, "action" text NOT NULL,
        "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_badge_events_action_valid" CHECK ("action" IN ('awarded', 'reversed')),
        CONSTRAINT "health_badge_events_user_key_unique_idx" UNIQUE("user_id", "event_key")
      );
      CREATE INDEX IF NOT EXISTS "health_badge_events_user_badge_created_idx" ON "health_badge_events" ("user_id", "badge_key", "created_at");
    `,
  },
  {
    id: "0061_health_timezone_provenance",
    sql: `
      ALTER TABLE "health_profiles" ADD COLUMN IF NOT EXISTS "time_zone" text;
      ALTER TABLE "health_profiles" ADD COLUMN IF NOT EXISTS "utc_offset_minutes" integer;
      ALTER TABLE "body_measurements" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "body_measurements" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
      ALTER TABLE "hydration_entries" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "hydration_entries" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
      ALTER TABLE "fasting_windows" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "fasting_windows" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
      ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "nutrition_diary_entries" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "recorded_time_zone" text;
      ALTER TABLE "workouts" ADD COLUMN IF NOT EXISTS "recorded_utc_offset_minutes" integer;
    `,
  },
  {
    id: "0062_health_planning_handoff",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_planning_drafts" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "title" text NOT NULL, "category" text NOT NULL, "evidence_start" date NOT NULL, "evidence_end" date NOT NULL,
        "evidence_series" jsonb NOT NULL DEFAULT '[]'::jsonb, "state" text NOT NULL DEFAULT 'pending',
        "quest_id" integer REFERENCES "quests"("id") ON DELETE set null, "created_at" timestamp NOT NULL DEFAULT now(), "decided_at" timestamp,
        CONSTRAINT "health_planning_drafts_state_valid" CHECK ("state" IN ('pending', 'executing', 'succeeded', 'rejected', 'failed')),
        CONSTRAINT "health_planning_drafts_category_valid" CHECK ("category" IN ('health', 'fitness', 'nutrition', 'recovery', 'personal'))
      );
      CREATE INDEX IF NOT EXISTS "health_planning_drafts_user_state_created_idx" ON "health_planning_drafts" ("user_id", "state", "created_at");
    `,
  },
  {
    id: "0063_hydration_reminder_preferences",
    sql: `
      ALTER TABLE "health_profiles" ADD COLUMN IF NOT EXISTS "hydration_reminder_enabled" boolean NOT NULL DEFAULT false;
      ALTER TABLE "health_profiles" ADD COLUMN IF NOT EXISTS "hydration_reminder_interval_minutes" integer NOT NULL DEFAULT 120;
      ALTER TABLE "health_profiles" DROP CONSTRAINT IF EXISTS "health_profiles_hydration_reminder_interval_valid";
      ALTER TABLE "health_profiles" ADD CONSTRAINT "health_profiles_hydration_reminder_interval_valid" CHECK ("hydration_reminder_interval_minutes" BETWEEN 30 AND 480);
    `,
  },
  {
    id: "0064_body_measurement_protocols",
    sql: `
      ALTER TABLE "body_measurements" ADD COLUMN IF NOT EXISTS "measurement_method" text NOT NULL DEFAULT 'unspecified';
      ALTER TABLE "body_measurements" ADD COLUMN IF NOT EXISTS "measurement_protocol" text;
      ALTER TABLE "body_measurements" DROP CONSTRAINT IF EXISTS "body_measurements_method_valid";
      ALTER TABLE "body_measurements" ADD CONSTRAINT "body_measurements_method_valid" CHECK ("measurement_method" IN ('unspecified', 'scale', 'tape', 'bia', 'caliper', 'dexa', 'bod_pod', 'professional', 'other'));
      CREATE INDEX IF NOT EXISTS "body_measurements_user_metric_unit_method_date_idx" ON "body_measurements" ("user_id", "metric", "unit", "measurement_method", "observed_at");
    `,
  },
  {
    id: "0065_workout_revisions",
    sql: `
      CREATE TABLE IF NOT EXISTS "workout_revisions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "workout_id" integer NOT NULL REFERENCES "workouts"("id") ON DELETE cascade, "revision_number" integer NOT NULL,
        "snapshot" jsonb NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workout_revisions_number_unique_idx" UNIQUE("workout_id", "revision_number")
      );
      CREATE INDEX IF NOT EXISTS "workout_revisions_user_idx" ON "workout_revisions" ("user_id", "workout_id");
      INSERT INTO "workout_revisions" ("user_id", "workout_id", "revision_number", "snapshot")
      SELECT workout."user_id", workout."id", 1, jsonb_build_object(
        'workout', to_jsonb(workout),
        'exercises', COALESCE((
          SELECT jsonb_agg(to_jsonb(exercise) || jsonb_build_object(
            'setRecords', COALESCE((SELECT jsonb_agg(to_jsonb(set_record) ORDER BY set_record."set_order") FROM "workout_sets" set_record WHERE set_record."workout_exercise_id" = exercise."id"), '[]'::jsonb)
          ) ORDER BY exercise."sort_order") FROM "workout_exercises" exercise WHERE exercise."workout_id" = workout."id"
        ), '[]'::jsonb)
      )
      FROM "workouts" workout
      WHERE NOT EXISTS (SELECT 1 FROM "workout_revisions" revision WHERE revision."workout_id" = workout."id");
    `,
  },
  {
    id: "0066_health_connection_foundation",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_connections" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "provider" text NOT NULL, "provider_name" text NOT NULL, "status" text NOT NULL DEFAULT 'pending',
        "scopes" jsonb NOT NULL DEFAULT '[]'::jsonb, "consent_version" text NOT NULL, "consented_at" timestamp NOT NULL DEFAULT now(),
        "credential_ref" text, "last_sync_at" timestamp, "last_error_code" text, "revoked_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_connections_status_valid" CHECK ("status" IN ('pending', 'active', 'paused', 'error', 'revoked'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "health_connections_user_provider_unique_idx" ON "health_connections" ("user_id", "provider");
      CREATE INDEX IF NOT EXISTS "health_connections_user_status_idx" ON "health_connections" ("user_id", "status");
      CREATE TABLE IF NOT EXISTS "health_sync_cursors" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "connection_id" integer NOT NULL REFERENCES "health_connections"("id") ON DELETE cascade, "resource_type" text NOT NULL,
        "cursor_value" text, "status" text NOT NULL DEFAULT 'idle', "consecutive_failures" integer NOT NULL DEFAULT 0,
        "last_attempt_at" timestamp, "last_success_at" timestamp, "next_retry_at" timestamp, "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_sync_cursors_status_valid" CHECK ("status" IN ('idle', 'syncing', 'retry_wait', 'paused', 'revoked'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "health_sync_cursors_connection_resource_unique_idx" ON "health_sync_cursors" ("connection_id", "resource_type");
      CREATE INDEX IF NOT EXISTS "health_sync_cursors_user_status_idx" ON "health_sync_cursors" ("user_id", "status");
      CREATE TABLE IF NOT EXISTS "health_import_runs" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "connection_id" integer NOT NULL REFERENCES "health_connections"("id") ON DELETE cascade, "provider" text NOT NULL,
        "resource_type" text NOT NULL, "status" text NOT NULL DEFAULT 'running', "fetched_count" integer NOT NULL DEFAULT 0,
        "imported_count" integer NOT NULL DEFAULT 0, "replayed_count" integer NOT NULL DEFAULT 0, "corrected_count" integer NOT NULL DEFAULT 0,
        "suppressed_count" integer NOT NULL DEFAULT 0, "failed_count" integer NOT NULL DEFAULT 0, "error_code" text,
        "started_at" timestamp NOT NULL DEFAULT now(), "finished_at" timestamp,
        CONSTRAINT "health_import_runs_status_valid" CHECK ("status" IN ('running', 'succeeded', 'failed')),
        CONSTRAINT "health_import_runs_counts_nonnegative" CHECK ("fetched_count" >= 0 AND "imported_count" >= 0 AND "replayed_count" >= 0 AND "corrected_count" >= 0 AND "suppressed_count" >= 0 AND "failed_count" >= 0)
      );
      CREATE INDEX IF NOT EXISTS "health_import_runs_user_started_idx" ON "health_import_runs" ("user_id", "started_at");
      CREATE INDEX IF NOT EXISTS "health_import_runs_connection_status_idx" ON "health_import_runs" ("connection_id", "status");
      CREATE TABLE IF NOT EXISTS "health_import_failures" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "connection_id" integer NOT NULL REFERENCES "health_connections"("id") ON DELETE cascade,
        "run_id" integer NOT NULL REFERENCES "health_import_runs"("id") ON DELETE cascade, "provider" text NOT NULL,
        "resource_type" text NOT NULL, "error_code" text NOT NULL, "retryable" boolean NOT NULL DEFAULT true,
        "status" text NOT NULL DEFAULT 'retry_wait', "next_retry_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(), "resolved_at" timestamp,
        CONSTRAINT "health_import_failures_status_valid" CHECK ("status" IN ('retry_wait', 'resolved', 'abandoned'))
      );
      CREATE INDEX IF NOT EXISTS "health_import_failures_user_status_idx" ON "health_import_failures" ("user_id", "status");
      CREATE INDEX IF NOT EXISTS "health_import_failures_run_idx" ON "health_import_failures" ("run_id");
      CREATE TABLE IF NOT EXISTS "health_source_records" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "connection_id" integer NOT NULL REFERENCES "health_connections"("id") ON DELETE cascade, "provider" text NOT NULL,
        "source_record_id" text NOT NULL, "record_type" text NOT NULL, "observed_at" timestamp NOT NULL,
        "received_at" timestamp NOT NULL DEFAULT now(), "payload_fingerprint" text NOT NULL, "transform_version" text NOT NULL,
        "state" text NOT NULL DEFAULT 'active', "source_payload" jsonb NOT NULL DEFAULT '{}'::jsonb, "source_metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
        CONSTRAINT "health_source_records_state_valid" CHECK ("state" IN ('active', 'superseded', 'deleted'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "health_source_records_user_provider_record_fingerprint_unique_idx" ON "health_source_records" ("user_id", "provider", "source_record_id", "payload_fingerprint");
      CREATE INDEX IF NOT EXISTS "health_source_records_user_observed_idx" ON "health_source_records" ("user_id", "observed_at");
      CREATE TABLE IF NOT EXISTS "health_source_suppressions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "connection_id" integer NOT NULL REFERENCES "health_connections"("id") ON DELETE cascade, "provider" text NOT NULL,
        "source_record_key_hash" text NOT NULL, "reason" text NOT NULL DEFAULT 'user_deleted', "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_source_suppressions_reason_valid" CHECK ("reason" IN ('user_deleted'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "health_source_suppressions_user_provider_key_unique_idx" ON "health_source_suppressions" ("user_id", "provider", "source_record_key_hash");
      CREATE TABLE IF NOT EXISTS "health_source_preferences" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "metric_key" text NOT NULL, "ordered_sources" jsonb NOT NULL DEFAULT '[]'::jsonb, "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "health_source_preferences_user_metric_unique_idx" ON "health_source_preferences" ("user_id", "metric_key");
      CREATE TABLE IF NOT EXISTS "health_connection_audits" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "connection_id" integer REFERENCES "health_connections"("id") ON DELETE set null, "provider" text NOT NULL,
        "action" text NOT NULL, "details" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_connection_audits_action_valid" CHECK ("action" IN ('consent_intent_created', 'paused', 'resumed', 'retry_requested', 'revoked', 'cancelled', 'imports_deleted', 'source_priority_updated'))
      );
      CREATE INDEX IF NOT EXISTS "health_connection_audits_user_created_idx" ON "health_connection_audits" ("user_id", "created_at");
    `,
  },
  {
    id: "0067_health_observation_intervals",
    sql: `
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "temporal_type" text NOT NULL DEFAULT 'instant';
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "interval_start_at" timestamp;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "interval_end_at" timestamp;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "aggregation_kind" text NOT NULL DEFAULT 'average';
      DO $$ BEGIN
        ALTER TABLE "health_observations" ADD CONSTRAINT "health_observations_temporal_type_valid" CHECK ("temporal_type" IN ('instant', 'interval'));
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        ALTER TABLE "health_observations" ADD CONSTRAINT "health_observations_aggregation_kind_valid" CHECK ("aggregation_kind" IN ('sum', 'average', 'latest'));
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        ALTER TABLE "health_observations" ADD CONSTRAINT "health_observations_interval_shape_valid" CHECK (
          ("temporal_type" = 'instant' AND "interval_start_at" IS NULL AND "interval_end_at" IS NULL)
          OR ("temporal_type" = 'interval' AND "interval_start_at" IS NOT NULL AND "interval_end_at" IS NOT NULL AND "interval_start_at" < "interval_end_at" AND "observed_at" = "interval_end_at")
        );
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      CREATE INDEX IF NOT EXISTS "health_observations_user_metric_interval_idx" ON "health_observations" ("user_id", "metric_key", "interval_start_at", "interval_end_at");
    `,
  },
  {
    id: "0068_health_observation_calculation_preferences",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_observation_calculation_preferences" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "observation_id" integer NOT NULL REFERENCES "health_observations"("id") ON DELETE cascade,
        "included" boolean NOT NULL DEFAULT true,
        "reason" text NOT NULL DEFAULT 'overlap_resolution',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_observation_calculation_preferences_reason_valid" CHECK ("reason" IN ('overlap_resolution'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "health_observation_calculation_preferences_user_observation_unique_idx" ON "health_observation_calculation_preferences" ("user_id", "observation_id");
    `,
  },
  {
    id: "0069_health_lab_collection_metadata",
    sql: `
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "specimen_type" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "collected_at" timestamp;
      DO $$ BEGIN
        ALTER TABLE "health_observations" ADD CONSTRAINT "health_observations_lab_collection_metadata_valid" CHECK (("specimen_type" IS NULL AND "collected_at" IS NULL) OR "category" = 'lab');
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      CREATE INDEX IF NOT EXISTS "health_observations_user_collected_at_idx" ON "health_observations" ("user_id", "collected_at");
    `,
  },
  {
    id: "0070_workout_program_completion_evidence",
    sql: `
      ALTER TABLE "workout_program_sessions" ADD COLUMN IF NOT EXISTS "completion_link_lost_at" timestamp;
      ALTER TABLE "workout_program_sessions" DROP CONSTRAINT IF EXISTS "workout_program_sessions_completion_valid";
      ALTER TABLE "workout_program_sessions" ADD CONSTRAINT "workout_program_sessions_completion_valid" CHECK (
        "status" <> 'completed' OR "completed_workout_id" IS NOT NULL OR "completion_link_lost_at" IS NOT NULL
      );
      CREATE OR REPLACE FUNCTION "lyfeos_mark_program_completion_link_lost"() RETURNS trigger AS $$
      BEGIN
        UPDATE "workout_program_sessions" SET "completion_link_lost_at" = now(), "updated_at" = now() WHERE "completed_workout_id" = OLD."id";
        RETURN OLD;
      END;
      $$ LANGUAGE plpgsql;
      DROP TRIGGER IF EXISTS "workouts_mark_program_completion_link_lost" ON "workouts";
      CREATE TRIGGER "workouts_mark_program_completion_link_lost" BEFORE DELETE ON "workouts" FOR EACH ROW EXECUTE FUNCTION "lyfeos_mark_program_completion_link_lost"();
    `,
  },
  {
    id: "0071_workout_program_mission_reference",
    sql: `
      ALTER TABLE "workout_program_sessions" ADD COLUMN IF NOT EXISTS "mission_id" integer REFERENCES "quests"("id") ON DELETE SET NULL;
      CREATE INDEX IF NOT EXISTS "workout_program_sessions_user_mission_idx" ON "workout_program_sessions" ("user_id", "mission_id");
    `,
  },
  {
    id: "0072_workout_history_exercise_index",
    sql: `
      CREATE INDEX IF NOT EXISTS "workout_exercises_workout_idx" ON "workout_exercises" ("workout_id");
    `,
  },
  {
    id: "0073_health_integrity_monitor_indexes",
    sql: `
      CREATE INDEX IF NOT EXISTS "workout_program_sessions_status_completion_idx" ON "workout_program_sessions" ("status", "completed_workout_id", "completion_link_lost_at");
      CREATE INDEX IF NOT EXISTS "workout_program_sessions_completed_workout_idx" ON "workout_program_sessions" ("completed_workout_id");
      CREATE INDEX IF NOT EXISTS "health_planning_drafts_state_decided_idx" ON "health_planning_drafts" ("state", "decided_at");
      CREATE INDEX IF NOT EXISTS "health_source_records_connection_user_idx" ON "health_source_records" ("connection_id", "user_id");
      CREATE INDEX IF NOT EXISTS "health_import_runs_status_started_idx" ON "health_import_runs" ("status", "started_at");
      CREATE INDEX IF NOT EXISTS "health_import_failures_status_retry_idx" ON "health_import_failures" ("status", "next_retry_at", "resolved_at");
      CREATE INDEX IF NOT EXISTS "health_sync_cursors_status_attempt_idx" ON "health_sync_cursors" ("status", "last_attempt_at", "next_retry_at", "consecutive_failures");
      CREATE INDEX IF NOT EXISTS "health_connections_status_error_idx" ON "health_connections" ("status", "last_error_code");
    `,
  },
  {
    id: "0074_mission_lifecycle_idempotency",
    sql: `
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "lifecycle_key" text;
      UPDATE "quests" AS q
      SET "lifecycle_key" = 'health-planning-draft:' || d."id"::text
      FROM "health_planning_drafts" AS d
      WHERE d."quest_id" = q."id"
        AND d."user_id" = q."user_id"
        AND q."lifecycle_key" IS NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "quests_user_lifecycle_key_unique_idx"
        ON "quests" ("user_id", "lifecycle_key")
        WHERE "lifecycle_key" IS NOT NULL;
    `,
  },
  {
    id: "0075_health_metric_panels",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_metric_panels" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL,
        "left_series_id" text NOT NULL,
        "right_series_id" text NOT NULL,
        "period_days" integer NOT NULL DEFAULT 30,
        "rolling_average" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_metric_panels_period_valid" CHECK ("period_days" IN (30, 90, 365, 730, 3650)),
        CONSTRAINT "health_metric_panels_series_distinct" CHECK ("left_series_id" <> "right_series_id"),
        CONSTRAINT "health_metric_panels_user_name_unique_idx" UNIQUE ("user_id", "name")
      );
      CREATE INDEX IF NOT EXISTS "health_metric_panels_user_updated_idx" ON "health_metric_panels" ("user_id", "updated_at");
    `,
  },
  {
    id: "0076_sleep_sessions",
    sql: `
      CREATE TABLE IF NOT EXISTS "sleep_sessions" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "started_at" timestamp NOT NULL,
        "ended_at" timestamp NOT NULL,
        "source" text NOT NULL DEFAULT 'manual',
        "device_name" text,
        "method" text,
        "awake_minutes" integer,
        "light_minutes" integer,
        "deep_minutes" integer,
        "rem_minutes" integer,
        "subjective_quality" integer,
        "note" text,
        "recorded_time_zone" text,
        "recorded_utc_offset_minutes" integer,
        "revision" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "sleep_sessions_time_valid" CHECK ("ended_at" > "started_at" AND "ended_at" <= "started_at" + interval '36 hours'),
        CONSTRAINT "sleep_sessions_source_valid" CHECK ("source" IN ('manual', 'transcribed_device', 'imported')),
        CONSTRAINT "sleep_sessions_quality_valid" CHECK ("subjective_quality" IS NULL OR "subjective_quality" BETWEEN 1 AND 5),
        CONSTRAINT "sleep_sessions_revision_valid" CHECK ("revision" > 0),
        CONSTRAINT "sleep_sessions_stages_valid" CHECK (
          ("awake_minutes" IS NULL OR "awake_minutes" >= 0) AND
          ("light_minutes" IS NULL OR "light_minutes" >= 0) AND
          ("deep_minutes" IS NULL OR "deep_minutes" >= 0) AND
          ("rem_minutes" IS NULL OR "rem_minutes" >= 0) AND
          COALESCE("awake_minutes", 0) + COALESCE("light_minutes", 0) + COALESCE("deep_minutes", 0) + COALESCE("rem_minutes", 0)
            <= EXTRACT(epoch FROM ("ended_at" - "started_at")) / 60
        )
      );
      CREATE INDEX IF NOT EXISTS "sleep_sessions_user_started_idx" ON "sleep_sessions" ("user_id", "started_at");
    `,
  },
  {
    id: "0077_ingredient_scan_corrections",
    sql: `
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "updated_at" timestamp NOT NULL DEFAULT now();
      CREATE INDEX IF NOT EXISTS "ingredient_scans_user_barcode_idx" ON "ingredient_scans" ("user_id", "barcode");
    `,
  },
  {
    id: "0078_supplement_schedule_history",
    sql: `
      ALTER TABLE "supplement_schedules" ADD COLUMN IF NOT EXISTS "reminder_enabled" boolean NOT NULL DEFAULT false;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "name_snapshot" text;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "amount_snapshot" real;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "unit_snapshot" text;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "time_of_day_snapshot" text;
      UPDATE "supplement_schedule_events" AS e
      SET "name_snapshot" = s."name", "amount_snapshot" = s."amount", "unit_snapshot" = s."unit", "time_of_day_snapshot" = s."time_of_day"
      FROM "supplement_schedules" AS s
      WHERE e."schedule_id" = s."id" AND e."name_snapshot" IS NULL;
      ALTER TABLE "supplement_schedule_events" ALTER COLUMN "name_snapshot" SET NOT NULL;
      CREATE INDEX IF NOT EXISTS "supplement_schedule_events_user_date_idx" ON "supplement_schedule_events" ("user_id", "date");
    `,
  },
  {
    id: "0079_health_target_revisions",
    sql: `
      ALTER TABLE "health_targets" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      CREATE TABLE IF NOT EXISTS "health_target_revisions" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "target_id" integer NOT NULL,
        "revision_number" integer NOT NULL,
        "action" text NOT NULL,
        "snapshot" jsonb NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_target_revisions_revision_valid" CHECK ("revision_number" > 0),
        CONSTRAINT "health_target_revisions_action_valid" CHECK ("action" IN ('baseline', 'created', 'updated', 'deleted')),
        CONSTRAINT "health_target_revisions_user_target_revision_unique_idx" UNIQUE ("user_id", "target_id", "revision_number")
      );
      INSERT INTO "health_target_revisions" ("user_id", "target_id", "revision_number", "action", "snapshot", "created_at")
      SELECT t."user_id", t."id", t."revision", 'baseline', to_jsonb(t), COALESCE(t."updated_at", t."created_at", now())
      FROM "health_targets" AS t
      ON CONFLICT ("user_id", "target_id", "revision_number") DO NOTHING;
      CREATE INDEX IF NOT EXISTS "health_target_revisions_user_created_idx" ON "health_target_revisions" ("user_id", "created_at");
    `,
  },
  {
    id: "0080_supplement_product_provenance",
    sql: `
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "brand" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "manufacturer" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "form" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "barcode" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "lot_number" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "expires_on" date;
      ALTER TABLE "supplement_schedules" ADD COLUMN IF NOT EXISTS "brand" text;
      ALTER TABLE "supplement_schedules" ADD COLUMN IF NOT EXISTS "manufacturer" text;
      ALTER TABLE "supplement_schedules" ADD COLUMN IF NOT EXISTS "form" text;
      ALTER TABLE "supplement_schedules" ADD COLUMN IF NOT EXISTS "barcode" text;
      ALTER TABLE "supplement_schedules" ADD COLUMN IF NOT EXISTS "lot_number" text;
      ALTER TABLE "supplement_schedules" ADD COLUMN IF NOT EXISTS "expires_on" date;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "brand_snapshot" text;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "manufacturer_snapshot" text;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "form_snapshot" text;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "barcode_snapshot" text;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "lot_number_snapshot" text;
      ALTER TABLE "supplement_schedule_events" ADD COLUMN IF NOT EXISTS "expires_on_snapshot" date;
      UPDATE "supplement_schedule_events" AS e
      SET "brand_snapshot" = s."brand", "manufacturer_snapshot" = s."manufacturer", "form_snapshot" = s."form",
          "barcode_snapshot" = s."barcode", "lot_number_snapshot" = s."lot_number", "expires_on_snapshot" = s."expires_on"
      FROM "supplement_schedules" AS s WHERE e."schedule_id" = s."id";
      CREATE INDEX IF NOT EXISTS "supplement_entries_user_barcode_idx" ON "supplement_entries" ("user_id", "barcode");
      CREATE INDEX IF NOT EXISTS "supplement_schedules_user_barcode_idx" ON "supplement_schedules" ("user_id", "barcode");
    `,
  },
  {
    id: "0081_health_planning_draft_events",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_planning_draft_events" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "draft_id" integer NOT NULL REFERENCES "health_planning_drafts"("id") ON DELETE cascade,
        "action" text NOT NULL,
        "title_snapshot" text NOT NULL,
        "category_snapshot" text NOT NULL,
        "quest_id_snapshot" integer,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_planning_draft_events_action_valid" CHECK ("action" IN ('created', 'confirmed', 'rejected')),
        CONSTRAINT "health_planning_draft_events_draft_action_unique_idx" UNIQUE ("draft_id", "action")
      );
      INSERT INTO "health_planning_draft_events" ("user_id", "draft_id", "action", "title_snapshot", "category_snapshot", "created_at")
      SELECT "user_id", "id", 'created', "title", "category", "created_at" FROM "health_planning_drafts"
      ON CONFLICT ("draft_id", "action") DO NOTHING;
      INSERT INTO "health_planning_draft_events" ("user_id", "draft_id", "action", "title_snapshot", "category_snapshot", "quest_id_snapshot", "created_at")
      SELECT "user_id", "id", 'confirmed', "title", "category", "quest_id", COALESCE("decided_at", "created_at") FROM "health_planning_drafts" WHERE "state" = 'succeeded'
      ON CONFLICT ("draft_id", "action") DO NOTHING;
      INSERT INTO "health_planning_draft_events" ("user_id", "draft_id", "action", "title_snapshot", "category_snapshot", "created_at")
      SELECT "user_id", "id", 'rejected', "title", "category", COALESCE("decided_at", "created_at") FROM "health_planning_drafts" WHERE "state" = 'rejected'
      ON CONFLICT ("draft_id", "action") DO NOTHING;
      CREATE INDEX IF NOT EXISTS "health_planning_draft_events_user_created_idx" ON "health_planning_draft_events" ("user_id", "created_at");
    `,
  },
  {
    id: "0082_health_offline_capture",
    sql: `
      ALTER TABLE "sleep_sessions" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "sleep_sessions" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "recovery_activities" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      CREATE UNIQUE INDEX IF NOT EXISTS "sleep_sessions_user_mutation_unique_idx" ON "sleep_sessions" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "recovery_activities_user_mutation_unique_idx" ON "recovery_activities" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
    `,
  },
  {
    id: "0083_health_daily_offline_capture",
    sql: `
      ALTER TABLE "body_measurements" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "body_measurements" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      ALTER TABLE "hydration_entries" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "hydration_entries" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "supplement_entries" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "client_mutation_id" text;
      ALTER TABLE "health_observations" ADD COLUMN IF NOT EXISTS "mutation_payload_hash" text;
      CREATE UNIQUE INDEX IF NOT EXISTS "body_measurements_user_mutation_unique_idx" ON "body_measurements" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "hydration_entries_user_mutation_unique_idx" ON "hydration_entries" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "supplement_entries_user_mutation_unique_idx" ON "supplement_entries" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "health_observations_user_mutation_unique_idx" ON "health_observations" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
    `,
  },
  {
    id: "0084_health_metric_panel_series",
    sql: `
      ALTER TABLE "health_metric_panels" ADD COLUMN IF NOT EXISTS "series_ids" jsonb NOT NULL DEFAULT '[]'::jsonb;
      UPDATE "health_metric_panels" SET "series_ids" = jsonb_build_array("left_series_id", "right_series_id") WHERE jsonb_array_length("series_ids") = 0;
      ALTER TABLE "health_metric_panels" DROP CONSTRAINT IF EXISTS "health_metric_panels_series_count_valid";
      ALTER TABLE "health_metric_panels" ADD CONSTRAINT "health_metric_panels_series_count_valid" CHECK (jsonb_typeof("series_ids") = 'array' AND jsonb_array_length("series_ids") BETWEEN 2 AND 4);
    `,
  },
  {
    id: "0085_health_practice_reviews",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_practice_reviews" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "review_date" date NOT NULL,
        "domains" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "reflection" text NOT NULL,
        "next_experiment" text,
        "revision" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_practice_reviews_user_date_unique_idx" UNIQUE ("user_id", "review_date"),
        CONSTRAINT "health_practice_reviews_domains_valid" CHECK (jsonb_typeof("domains") = 'array' AND jsonb_array_length("domains") BETWEEN 1 AND 8),
        CONSTRAINT "health_practice_reviews_reflection_length" CHECK (char_length("reflection") BETWEEN 3 AND 2000),
        CONSTRAINT "health_practice_reviews_revision_positive" CHECK ("revision" > 0)
      );
      CREATE INDEX IF NOT EXISTS "health_practice_reviews_user_date_idx" ON "health_practice_reviews" ("user_id", "review_date" DESC);
    `,
  },
  {
    id: "0086_recovery_tag_policies",
    sql: `
      CREATE TABLE IF NOT EXISTS "recovery_tag_policies" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "normalized_tag" text NOT NULL,
        "display_tag" text NOT NULL,
        "classification" text NOT NULL DEFAULT 'private_sensitive',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "recovery_tag_policies_classification_valid" CHECK ("classification" IN ('private_sensitive', 'private_standard')),
        CONSTRAINT "recovery_tag_policies_user_tag_unique_idx" UNIQUE ("user_id", "normalized_tag")
      );
    `,
  },
  {
    id: "0087_health_ai_assistance",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_ai_requests" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "series_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "period_days" integer NOT NULL,
        "source_summary" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "provider" text NOT NULL DEFAULT 'none',
        "model" text,
        "state" text NOT NULL DEFAULT 'started',
        "boundary_kind" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "completed_at" timestamp,
        CONSTRAINT "health_ai_requests_state_valid" CHECK ("state" IN ('started', 'succeeded', 'blocked', 'failed')),
        CONSTRAINT "health_ai_requests_period_valid" CHECK ("period_days" IN (7, 30, 90))
      );
      CREATE INDEX IF NOT EXISTS "health_ai_requests_user_created_idx" ON "health_ai_requests" ("user_id", "created_at" DESC);
      CREATE TABLE IF NOT EXISTS "health_ai_drafts" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "request_id" integer NOT NULL REFERENCES "health_ai_requests"("id") ON DELETE cascade,
        "title" text NOT NULL,
        "reflection" text NOT NULL,
        "domains" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "next_experiment" text,
        "state" text NOT NULL DEFAULT 'pending',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "decided_at" timestamp,
        CONSTRAINT "health_ai_drafts_request_unique_idx" UNIQUE ("request_id"),
        CONSTRAINT "health_ai_drafts_state_valid" CHECK ("state" IN ('pending', 'saved', 'rejected')),
        CONSTRAINT "health_ai_drafts_domains_valid" CHECK (jsonb_typeof("domains") = 'array' AND jsonb_array_length("domains") BETWEEN 1 AND 8)
      );
      CREATE INDEX IF NOT EXISTS "health_ai_drafts_user_state_created_idx" ON "health_ai_drafts" ("user_id", "state", "created_at" DESC);
    `,
  },
  {
    id: "0088_workout_heart_rate_samples",
    sql: `
      CREATE TABLE IF NOT EXISTS "workout_heart_rate_samples" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "workout_id" integer NOT NULL REFERENCES "workouts"("id") ON DELETE cascade,
        "sampled_at" timestamp NOT NULL,
        "bpm" integer NOT NULL,
        "source" text NOT NULL,
        "device_name" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workout_hr_samples_bpm_valid" CHECK ("bpm" BETWEEN 20 AND 260),
        CONSTRAINT "workout_hr_samples_source_valid" CHECK ("source" IN ('manual', 'transcribed_device', 'imported')),
        CONSTRAINT "workout_hr_samples_workout_time_source_unique_idx" UNIQUE ("workout_id", "sampled_at", "source")
      );
      CREATE INDEX IF NOT EXISTS "workout_hr_samples_user_workout_idx" ON "workout_heart_rate_samples" ("user_id", "workout_id", "sampled_at");
    `,
  },
  {
    id: "0089_health_tracking_preferences",
    sql: `
      ALTER TABLE "health_profiles"
        ADD COLUMN IF NOT EXISTS "tracked_domains" jsonb NOT NULL DEFAULT '["nutrition","training","recovery","sleep","activity","body","metrics","supplements","planning","connections"]'::jsonb;
      ALTER TABLE "health_profiles" DROP CONSTRAINT IF EXISTS "health_profiles_tracked_domains_array";
      ALTER TABLE "health_profiles" ADD CONSTRAINT "health_profiles_tracked_domains_array"
        CHECK (jsonb_typeof("tracked_domains") = 'array' AND jsonb_array_length("tracked_domains") <= 10);
    `,
  },
  {
    id: "0090_clerk_user_identity",
    sql: `
      ALTER TABLE "users" ALTER COLUMN "password" DROP NOT NULL;
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "clerk_id" text;
      CREATE UNIQUE INDEX IF NOT EXISTS "users_clerk_id_unique" ON "users" ("clerk_id");
    `,
  },
  {
    id: "0091_runtime_schema_reconciliation",
    sql: `
      ALTER TABLE "user_stats" ADD COLUMN IF NOT EXISTS "wealth_tokens_current" integer NOT NULL DEFAULT 100;
      ALTER TABLE "user_stats" ADD COLUMN IF NOT EXISTS "wealth_tokens_max" integer NOT NULL DEFAULT 100;
      ALTER TABLE "user_stats" ALTER COLUMN "primary_color" SET DEFAULT '#ffffff';

      ALTER TABLE "user_profile" ADD COLUMN IF NOT EXISTS "custom_reflection_prompts" jsonb DEFAULT '{"wentWell":"What went well today?","couldBeBetter":"What could have been better?","learned":"What did I learn?"}'::jsonb;
      ALTER TABLE "user_profile" ADD COLUMN IF NOT EXISTS "blue_light_filter" boolean DEFAULT false;
      ALTER TABLE "user_profile" ADD COLUMN IF NOT EXISTS "haptic_feedback" boolean DEFAULT true;
      ALTER TABLE "user_profile" ADD COLUMN IF NOT EXISTS "sound_effects" boolean DEFAULT true;
      ALTER TABLE "user_profile" ADD COLUMN IF NOT EXISTS "completed_tutorials" text[] DEFAULT ARRAY[]::text[];

      ALTER TABLE "calendar_events" ADD COLUMN IF NOT EXISTS "end_time" text;
      ALTER TABLE "calendar_events" ADD COLUMN IF NOT EXISTS "location" text;
      ALTER TABLE "calendar_events" ADD COLUMN IF NOT EXISTS "all_day" boolean DEFAULT false;
      ALTER TABLE "calendar_events" ADD COLUMN IF NOT EXISTS "external_id" text;
      ALTER TABLE "calendar_events" ADD COLUMN IF NOT EXISTS "external_source" text;

      ALTER TABLE "folders" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT 'local';
      ALTER TABLE "folders" ADD COLUMN IF NOT EXISTS "external_id" text;
      ALTER TABLE "folders" ADD COLUMN IF NOT EXISTS "external_url" text;
      ALTER TABLE "folders" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp;

      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "source" text NOT NULL DEFAULT 'local';
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "external_id" text;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "external_url" text;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "last_synced_at" timestamp;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "file_type" text;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "file_data" text;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "file_size" integer;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "mime_type" text;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "thumbnail_data" text;
      ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp;

      CREATE TABLE IF NOT EXISTS "ritual_groups" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id"),
        "value" text NOT NULL,
        "label" text NOT NULL,
        "description" text,
        "parent_group_value" text,
        "created_at" timestamp NOT NULL DEFAULT now()
      );

      CREATE TABLE IF NOT EXISTS "mission_views" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL,
        "view_type" text NOT NULL,
        "filters" jsonb DEFAULT '{}'::jsonb,
        "columns" jsonb DEFAULT '[]'::jsonb,
        "sort_by" text,
        "sort_direction" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      );

      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "ritual_group" text;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "linked_items" jsonb DEFAULT '[]'::jsonb;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "external_id" text;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "external_source" text;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "location" text;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "all_day" boolean DEFAULT false;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "timezone" text;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "url" text;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "attendees" jsonb DEFAULT '[]'::jsonb;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "mission_status" text DEFAULT 'confirmed';
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "view_id" integer;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "view_column" text;

      ALTER TABLE "push_subscriptions" ADD COLUMN IF NOT EXISTS "fcm_token" text;

      CREATE TABLE IF NOT EXISTS "waitlist_emails" (
        "id" serial PRIMARY KEY,
        "email" text NOT NULL UNIQUE,
        "referral_source" text,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
    `,
  },
  {
    id: "0092_health_planning_consent_lifecycle",
    sql: `
      ALTER TABLE "health_planning_drafts" ADD COLUMN IF NOT EXISTS "expires_at" timestamp;
      UPDATE "health_planning_drafts" SET "expires_at" = "created_at" + interval '7 days' WHERE "expires_at" IS NULL;
      ALTER TABLE "health_planning_drafts" ALTER COLUMN "expires_at" SET DEFAULT (now() + interval '7 days');
      ALTER TABLE "health_planning_drafts" ALTER COLUMN "expires_at" SET NOT NULL;
      ALTER TABLE "health_planning_drafts" DROP CONSTRAINT IF EXISTS "health_planning_drafts_state_valid";
      ALTER TABLE "health_planning_drafts" ADD CONSTRAINT "health_planning_drafts_state_valid"
        CHECK ("state" IN ('pending', 'executing', 'succeeded', 'rejected', 'failed', 'expired', 'revoked'));
      CREATE INDEX IF NOT EXISTS "health_planning_drafts_pending_expiry_idx" ON "health_planning_drafts" ("expires_at") WHERE "state" = 'pending';
      ALTER TABLE "health_planning_draft_events" ADD COLUMN IF NOT EXISTS "scope_snapshot" text NOT NULL DEFAULT 'mission_title_only';
      ALTER TABLE "health_planning_draft_events" ADD COLUMN IF NOT EXISTS "expires_at_snapshot" timestamp;
      UPDATE "health_planning_draft_events" e SET "expires_at_snapshot" = d."expires_at"
        FROM "health_planning_drafts" d WHERE e."draft_id" = d."id" AND e."expires_at_snapshot" IS NULL;
      ALTER TABLE "health_planning_draft_events" ALTER COLUMN "expires_at_snapshot" SET NOT NULL;
      ALTER TABLE "health_planning_draft_events" DROP CONSTRAINT IF EXISTS "health_planning_draft_events_action_valid";
      ALTER TABLE "health_planning_draft_events" ADD CONSTRAINT "health_planning_draft_events_action_valid"
        CHECK ("action" IN ('created', 'confirmed', 'rejected', 'expired', 'revoked'));
    `,
  },
  {
    id: "0093_health_report_query_indexes",
    sql: `
      CREATE INDEX IF NOT EXISTS "hydration_entries_user_occurred_idx"
        ON "hydration_entries" ("user_id", "occurred_at");
      CREATE INDEX IF NOT EXISTS "health_observations_user_metric_source_date_idx"
        ON "health_observations" ("user_id", "metric_key", "unit", "source", "observed_at");
    `,
  },
  {
    id: "0094_mission_review_authorization",
    sql: `
      CREATE TABLE IF NOT EXISTS "mission_review_invitations" (
        "id" serial PRIMARY KEY NOT NULL,
        "owner_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "mission_contract_id" integer NOT NULL REFERENCES "mission_contracts"("id") ON DELETE cascade,
        "reviewer_user_id" integer REFERENCES "users"("id") ON DELETE set null,
        "token_hash" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "expires_at" timestamp NOT NULL,
        "accepted_at" timestamp,
        "completed_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_review_invitations_status_valid" CHECK ("status" IN ('pending', 'accepted', 'revoked', 'completed', 'expired'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "mission_review_invitations_token_unique_idx" ON "mission_review_invitations" ("token_hash");
      CREATE INDEX IF NOT EXISTS "mission_review_invitations_owner_contract_idx" ON "mission_review_invitations" ("owner_user_id", "mission_contract_id", "created_at");
      CREATE INDEX IF NOT EXISTS "mission_review_invitations_reviewer_status_idx" ON "mission_review_invitations" ("reviewer_user_id", "status");
      ALTER TABLE "mission_reviews" ADD COLUMN IF NOT EXISTS "reviewer_user_id" integer REFERENCES "users"("id") ON DELETE set null;
      ALTER TABLE "mission_reviews" ADD COLUMN IF NOT EXISTS "review_invitation_id" integer REFERENCES "mission_review_invitations"("id") ON DELETE set null;
      CREATE UNIQUE INDEX IF NOT EXISTS "mission_reviews_invitation_unique_idx" ON "mission_reviews" ("review_invitation_id") WHERE "review_invitation_id" IS NOT NULL;
    `,
  },
  {
    id: "0095_workspace_tables_forms",
    sql: `
      CREATE TABLE IF NOT EXISTS "workspace_databases" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "title" text NOT NULL, "description" text, "category" text NOT NULL DEFAULT 'general', "favorite" boolean NOT NULL DEFAULT false,
        "definition" jsonb NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "workspace_databases_user_updated_idx" ON "workspace_databases" ("user_id", "updated_at");
      CREATE TABLE IF NOT EXISTS "workspace_database_rows" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "database_id" integer NOT NULL REFERENCES "workspace_databases"("id") ON DELETE cascade, "values" jsonb NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "workspace_database_rows_database_updated_idx" ON "workspace_database_rows" ("database_id", "updated_at");
      CREATE INDEX IF NOT EXISTS "workspace_database_rows_user_idx" ON "workspace_database_rows" ("user_id");
      CREATE TABLE IF NOT EXISTS "workspace_forms" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "database_id" integer NOT NULL REFERENCES "workspace_databases"("id") ON DELETE cascade, "title" text NOT NULL, "description" text,
        "field_ids" jsonb NOT NULL, "confirmation_text" text NOT NULL DEFAULT 'Response saved.', "active" boolean NOT NULL DEFAULT true,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "workspace_forms_user_updated_idx" ON "workspace_forms" ("user_id", "updated_at");
      CREATE INDEX IF NOT EXISTS "workspace_forms_database_idx" ON "workspace_forms" ("database_id");
    `,
  },
  {
    id: "0096_workflow_automations",
    sql: `
      CREATE TABLE IF NOT EXISTS "workflow_automations" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL, "description" text, "definition" jsonb NOT NULL, "enabled" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "workflow_automations_user_updated_idx" ON "workflow_automations" ("user_id", "updated_at");
      CREATE INDEX IF NOT EXISTS "workflow_automations_user_enabled_idx" ON "workflow_automations" ("user_id", "enabled");
      CREATE TABLE IF NOT EXISTS "workflow_automation_runs" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "automation_id" integer REFERENCES "workflow_automations"("id") ON DELETE set null, "automation_name" text NOT NULL,
        "trigger_type" text NOT NULL, "trigger_quest_id" integer REFERENCES "quests"("id") ON DELETE set null,
        "idempotency_key" text NOT NULL, "status" text NOT NULL DEFAULT 'running', "action_results" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "error_code" text, "created_at" timestamp NOT NULL DEFAULT now(), "completed_at" timestamp
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "workflow_automation_runs_user_automation_key_unique_idx" ON "workflow_automation_runs" ("user_id", "automation_id", "idempotency_key");
      CREATE INDEX IF NOT EXISTS "workflow_automation_runs_user_created_idx" ON "workflow_automation_runs" ("user_id", "created_at");
      CREATE INDEX IF NOT EXISTS "workflow_automation_runs_automation_created_idx" ON "workflow_automation_runs" ("automation_id", "created_at");
    `,
  },
  {
    id: "0097_projects_convergence",
    sql: `
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "outcome" text;
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "state" text NOT NULL DEFAULT 'planned';
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "start_date" text;
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "due_date" text;
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "completed_at" timestamp;
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      UPDATE "kanban_boards" SET "outcome" = COALESCE(NULLIF("outcome", ''), NULLIF("description", ''), 'Define the intended project outcome.') WHERE "outcome" IS NULL OR "outcome" = '';
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "project_id" integer;
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'quests_project_id_kanban_boards_id_fk' AND conrelid = 'quests'::regclass) THEN
          ALTER TABLE "quests" ADD CONSTRAINT "quests_project_id_kanban_boards_id_fk" FOREIGN KEY ("project_id") REFERENCES "kanban_boards"("id") ON DELETE SET NULL;
        END IF;
      END $$;
      CREATE INDEX IF NOT EXISTS "quests_user_project_idx" ON "quests" ("user_id", "project_id");
      CREATE TABLE IF NOT EXISTS "project_events" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "project_id" integer NOT NULL REFERENCES "kanban_boards"("id") ON DELETE cascade, "event_type" text NOT NULL,
        "from_state" text, "to_state" text, "aggregate_revision" integer NOT NULL, "actor_source" text NOT NULL DEFAULT 'ui',
        "occurred_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "project_events_project_occurred_idx" ON "project_events" ("project_id", "occurred_at");
      CREATE INDEX IF NOT EXISTS "project_events_user_occurred_idx" ON "project_events" ("user_id", "occurred_at");
    `,
  },
  {
    id: "0098_native_messages",
    sql: `
      CREATE TABLE IF NOT EXISTS "message_conversations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "created_by_user_id" integer REFERENCES "users"("id") ON DELETE set null,
        "title" text NOT NULL, "kind" text NOT NULL DEFAULT 'direct', "status" text NOT NULL DEFAULT 'open', "priority" text NOT NULL DEFAULT 'normal',
        "queue" text NOT NULL DEFAULT 'personal', "ai_mode" text NOT NULL DEFAULT 'observe', "snoozed_until" timestamp, "last_message_at" timestamp,
        "closed_at" timestamp, "version" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_conversations_kind_check" CHECK ("kind" IN ('direct','group')),
        CONSTRAINT "message_conversations_status_check" CHECK ("status" IN ('open','pending','snoozed','closed','spam')),
        CONSTRAINT "message_conversations_ai_mode_check" CHECK ("ai_mode" IN ('observe','suggest','approval','delegated'))
      );
      CREATE INDEX IF NOT EXISTS "message_conversations_status_updated_idx" ON "message_conversations" ("status", "updated_at");
      CREATE TABLE IF NOT EXISTS "message_conversation_participants" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "conversation_id" uuid NOT NULL REFERENCES "message_conversations"("id") ON DELETE cascade,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade, "role" text NOT NULL DEFAULT 'member', "status" text NOT NULL DEFAULT 'active',
        "inbox_status" text NOT NULL DEFAULT 'open', "snoozed_until" timestamp, "version" integer NOT NULL DEFAULT 1, "last_read_message_id" uuid,
        "last_read_at" timestamp, "joined_at" timestamp NOT NULL DEFAULT now(), "left_at" timestamp,
        CONSTRAINT "message_conversation_participant_unique" UNIQUE ("conversation_id","user_id"),
        CONSTRAINT "message_conversation_participants_status_check" CHECK ("status" IN ('active','left','blocked')),
        CONSTRAINT "message_conversation_participants_inbox_status_check" CHECK ("inbox_status" IN ('open','pending','snoozed','closed','spam'))
      );
      CREATE INDEX IF NOT EXISTS "message_conversation_participant_user_idx" ON "message_conversation_participants" ("user_id","status","conversation_id");
      CREATE TABLE IF NOT EXISTS "message_channel_bindings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "conversation_id" uuid NOT NULL REFERENCES "message_conversations"("id") ON DELETE cascade,
        "provider" text NOT NULL DEFAULT 'native', "connection_ref" text, "channel_kind" text NOT NULL DEFAULT 'native', "external_thread_id" text,
        "status" text NOT NULL DEFAULT 'active', "capabilities" jsonb NOT NULL DEFAULT '{"send":true,"receive":true,"receipts":true}'::jsonb,
        "version" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_channel_binding_native_unique" UNIQUE ("conversation_id","provider","channel_kind"),
        CONSTRAINT "message_channel_bindings_status_check" CHECK ("status" IN ('pending','active','disabled','revoked','error'))
      );
      CREATE TABLE IF NOT EXISTS "conversation_messages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "conversation_id" uuid NOT NULL REFERENCES "message_conversations"("id") ON DELETE cascade,
        "sender_user_id" integer REFERENCES "users"("id") ON DELETE set null, "sender_participant_ref" uuid, "direction" text NOT NULL DEFAULT 'outbound',
        "provider" text NOT NULL DEFAULT 'native', "body" text NOT NULL, "body_format" text NOT NULL DEFAULT 'plain', "status" text NOT NULL DEFAULT 'queued',
        "reply_to_message_id" uuid, "provider_message_id" text, "idempotency_key" text NOT NULL, "sent_at" timestamp, "received_at" timestamp,
        "version" integer NOT NULL DEFAULT 1, "extension" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "conversation_messages_sender_idempotency_unique" UNIQUE ("sender_user_id","idempotency_key"),
        CONSTRAINT "conversation_messages_body_format_check" CHECK ("body_format" IN ('plain','markdown','html')),
        CONSTRAINT "conversation_messages_status_check" CHECK ("status" IN ('draft','queued','sent','delivered','read','failed','bounced','rejected','received'))
      );
      CREATE INDEX IF NOT EXISTS "conversation_messages_conversation_created_idx" ON "conversation_messages" ("conversation_id","created_at");
      DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversation_messages_reply_to_message_id_fk') THEN
          ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_reply_to_message_id_fk" FOREIGN KEY ("reply_to_message_id") REFERENCES "conversation_messages"("id") ON DELETE set null;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'message_conversation_participants_last_read_message_id_fk') THEN
          ALTER TABLE "message_conversation_participants" ADD CONSTRAINT "message_conversation_participants_last_read_message_id_fk" FOREIGN KEY ("last_read_message_id") REFERENCES "conversation_messages"("id") ON DELETE set null;
        END IF;
      END $$;
      CREATE TABLE IF NOT EXISTS "message_attachments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "message_id" uuid NOT NULL REFERENCES "conversation_messages"("id") ON DELETE cascade,
        "document_id" integer REFERENCES "documents"("id") ON DELETE set null, "external_media_id" text, "attachment_kind" text NOT NULL DEFAULT 'file_ref',
        "filename" text, "mime_type" text, "size_bytes" integer, "duration_ms" integer, "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "version" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "message_attachments_message_idx" ON "message_attachments" ("message_id");
      CREATE TABLE IF NOT EXISTS "message_delivery_receipts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "message_id" uuid NOT NULL REFERENCES "conversation_messages"("id") ON DELETE cascade,
        "recipient_user_id" integer REFERENCES "users"("id") ON DELETE set null, "provider" text NOT NULL DEFAULT 'native', "state" text NOT NULL,
        "occurred_at" timestamp NOT NULL DEFAULT now(), "provider_receipt_id" text, "failure_code" text, "failure_detail" text,
        "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb, "version" integer NOT NULL DEFAULT 1,
        CONSTRAINT "message_delivery_receipt_state_unique" UNIQUE NULLS NOT DISTINCT ("message_id","recipient_user_id","state"),
        CONSTRAINT "message_delivery_receipts_state_check" CHECK ("state" IN ('queued','accepted','sent','delivered','read','failed','bounced','rejected'))
      );
      CREATE INDEX IF NOT EXISTS "message_delivery_receipts_message_occurred_idx" ON "message_delivery_receipts" ("message_id","occurred_at");
      CREATE TABLE IF NOT EXISTS "message_internal_notes" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "conversation_id" uuid NOT NULL REFERENCES "message_conversations"("id") ON DELETE cascade,
        "author_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade, "body" text NOT NULL, "visibility" text NOT NULL DEFAULT 'author_only',
        "version" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_internal_notes_visibility_check" CHECK ("visibility" = 'author_only')
      );
      CREATE INDEX IF NOT EXISTS "message_internal_notes_author_conversation_idx" ON "message_internal_notes" ("author_user_id","conversation_id","created_at");
      CREATE TABLE IF NOT EXISTS "message_audit_events" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "conversation_id" uuid NOT NULL REFERENCES "message_conversations"("id") ON DELETE cascade,
        "message_id" uuid REFERENCES "conversation_messages"("id") ON DELETE set null, "actor_user_id" integer REFERENCES "users"("id") ON DELETE set null,
        "event_type" text NOT NULL, "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb, "aggregate_version" integer NOT NULL, "occurred_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "message_audit_events_conversation_occurred_idx" ON "message_audit_events" ("conversation_id","occurred_at");
    `,
  },
  {
    id: "0099_native_message_interactions",
    sql: `
      ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "edited_at" timestamp;
      ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp;
      ALTER TABLE "message_attachments" ADD COLUMN IF NOT EXISTS "snapshot_data" text;
      ALTER TABLE "message_attachments" ADD COLUMN IF NOT EXISTS "snapshot_sha256" text;
      ALTER TABLE "message_attachments" ADD COLUMN IF NOT EXISTS "snapshot_at" timestamp;
      CREATE TABLE IF NOT EXISTS "message_reactions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "message_id" uuid NOT NULL REFERENCES "conversation_messages"("id") ON DELETE cascade,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "reaction" text NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_reactions_message_user_unique" UNIQUE ("message_id","user_id"),
        CONSTRAINT "message_reactions_value_check" CHECK ("reaction" IN ('❤️','👍','🎉','💪','🔥'))
      );
      CREATE INDEX IF NOT EXISTS "message_reactions_message_idx" ON "message_reactions" ("message_id");
      CREATE TABLE IF NOT EXISTS "message_edit_history" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "message_id" uuid NOT NULL REFERENCES "conversation_messages"("id") ON DELETE cascade,
        "editor_user_id" integer REFERENCES "users"("id") ON DELETE set null,
        "prior_body" text NOT NULL, "replacement_body" text NOT NULL, "prior_version" integer NOT NULL,
        "edited_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "message_edit_history_message_idx" ON "message_edit_history" ("message_id","edited_at");
    `,
  },
  {
    id: "0100_transformation_intelligence",
    sql: `
      ALTER TABLE "quests"
        ADD COLUMN IF NOT EXISTS "planning_context_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS "difficulty_calibration" jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS "planning_decision_source" text NOT NULL DEFAULT 'ui';
      ALTER TABLE "mission_contracts"
        ADD COLUMN IF NOT EXISTS "rubric_definition" jsonb NOT NULL DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS "rubric_version" integer NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS "acceptance_context_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS "progression_revision" integer NOT NULL DEFAULT 0;
      UPDATE "mission_contracts"
      SET "rubric_definition" = COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', 'criterion-' || criterion.ordinality,
          'requirement', criterion.value,
          'guidance', 'Compare this requirement with the submitted evidence.',
          'weight', 1,
          'required', true
        ) ORDER BY criterion.ordinality)
        FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof("mission_contracts"."required_evidence") = 'array' THEN "mission_contracts"."required_evidence" ELSE '[]'::jsonb END) WITH ORDINALITY AS criterion(value, ordinality)
      ), '[]'::jsonb)
      WHERE "rubric_definition" = '[]'::jsonb;
      ALTER TABLE "mission_reviews" ADD COLUMN IF NOT EXISTS "rubric_version" integer NOT NULL DEFAULT 1;
      ALTER TABLE "skill_progression_events"
        ADD COLUMN IF NOT EXISTS "progression_revision" integer NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS "reversal_of_id" integer REFERENCES "skill_progression_events"("id") ON DELETE restrict;
      ALTER TABLE "ai_action_records" ADD COLUMN IF NOT EXISTS "planning_context_snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb;
      CREATE TABLE IF NOT EXISTS "mission_review_appeals" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "mission_contract_id" integer NOT NULL REFERENCES "mission_contracts"("id") ON DELETE cascade,
        "mission_review_id" integer NOT NULL REFERENCES "mission_reviews"("id") ON DELETE cascade,
        "reviewer_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "reason" text NOT NULL,
        "status" text NOT NULL DEFAULT 'open',
        "resolution_summary" text,
        "resolved_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_review_appeals_status_valid" CHECK ("status" IN ('open','withdrawn','upheld','reconsidered'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "mission_review_appeals_open_review_unique_idx" ON "mission_review_appeals" ("mission_review_id") WHERE "status" = 'open';
      CREATE INDEX IF NOT EXISTS "mission_review_appeals_owner_created_idx" ON "mission_review_appeals" ("user_id","created_at");
      CREATE INDEX IF NOT EXISTS "mission_review_appeals_reviewer_status_idx" ON "mission_review_appeals" ("reviewer_user_id","status","created_at");
    `,
  },
  {
    id: "0101_gamification_contract",
    sql: `
      CREATE TABLE IF NOT EXISTS "activity_progression_events" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "event_key" text NOT NULL UNIQUE,
        "source_type" text NOT NULL,
        "source_id" integer NOT NULL,
        "action" text NOT NULL,
        "experience_delta" integer NOT NULL,
        "reason" text NOT NULL,
        "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "reversal_of_id" integer REFERENCES "activity_progression_events"("id") ON DELETE restrict,
        "source_occurred_at" timestamp NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "activity_progression_events_source_valid" CHECK ("source_type" IN ('mission','vision_goal')),
        CONSTRAINT "activity_progression_events_action_valid" CHECK ("action" IN ('earned','reversed')),
        CONSTRAINT "activity_progression_events_delta_valid" CHECK (("action" = 'earned' AND "experience_delta" > 0) OR ("action" = 'reversed' AND "experience_delta" < 0))
      );
      CREATE INDEX IF NOT EXISTS "activity_progression_events_user_created_idx" ON "activity_progression_events" ("user_id","created_at");
      CREATE INDEX IF NOT EXISTS "activity_progression_events_user_source_idx" ON "activity_progression_events" ("user_id","source_type","source_id");
      CREATE TABLE IF NOT EXISTS "progression_badge_events" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "event_key" text NOT NULL UNIQUE,
        "badge_key" text NOT NULL,
        "action" text NOT NULL,
        "evidence" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "reversal_of_id" integer REFERENCES "progression_badge_events"("id") ON DELETE restrict,
        "reason" text,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "progression_badge_events_action_valid" CHECK ("action" IN ('awarded','reversed'))
      );
      CREATE INDEX IF NOT EXISTS "progression_badge_events_user_created_idx" ON "progression_badge_events" ("user_id","created_at");
      CREATE INDEX IF NOT EXISTS "progression_badge_events_user_badge_idx" ON "progression_badge_events" ("user_id","badge_key","created_at");
      INSERT INTO "progression_badge_events" ("user_id","event_key","badge_key","action","evidence","created_at")
      SELECT "user_id", 'legacy-badge-award:' || "id", "badge_key", 'awarded', "evidence", "awarded_at"
      FROM "progression_badge_awards"
      ON CONFLICT ("event_key") DO NOTHING;
    `,
  },
  {
    id: "0102_ai_memory_governance",
    sql: `
      CREATE TABLE IF NOT EXISTS "ai_persona_profiles" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE cascade,
        "name" text NOT NULL,
        "interaction_style" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "lyfeos_presentation" jsonb NOT NULL DEFAULT '{"role":"LyfeOS companion"}'::jsonb,
        "ecosystem_sharing_enabled" boolean NOT NULL DEFAULT false,
        "allowed_destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "revision" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_persona_profiles_name_valid" CHECK (char_length(btrim("name")) BETWEEN 1 AND 32),
        CONSTRAINT "ai_persona_profiles_revision_valid" CHECK ("revision" > 0)
      );
      INSERT INTO "ai_persona_profiles" ("user_id", "name")
      SELECT "user_id", COALESCE(NULLIF(btrim("ai_assistant_name"), ''), 'NOVA') FROM "user_stats"
      ON CONFLICT ("user_id") DO NOTHING;
      CREATE TABLE IF NOT EXISTS "ai_memory_policies" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE cascade,
        "chat_history_days" integer,
        "context_receipt_days" integer NOT NULL DEFAULT 90,
        "action_receipt_days" integer NOT NULL DEFAULT 365,
        "cross_product_memory_enabled" boolean NOT NULL DEFAULT false,
        "allowed_destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_memory_chat_retention_valid" CHECK ("chat_history_days" IS NULL OR "chat_history_days" IN (30,90,365)),
        CONSTRAINT "ai_memory_context_retention_valid" CHECK ("context_receipt_days" IN (30,90,365)),
        CONSTRAINT "ai_memory_action_retention_valid" CHECK ("action_receipt_days" IN (90,365,1095))
      );
      CREATE TABLE IF NOT EXISTS "ai_context_receipts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "conversation_id" integer REFERENCES "conversations"("id") ON DELETE cascade,
        "assistant_message_id" integer REFERENCES "messages"("id") ON DELETE set null,
        "purpose" text NOT NULL DEFAULT 'assistant_response',
        "sources" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "disclosure" text NOT NULL DEFAULT 'Sources were made available as context; the response remains model-generated.',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "expires_at" timestamp NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "ai_context_receipts_user_created_idx" ON "ai_context_receipts" ("user_id","created_at");
      ALTER TABLE "ai_action_records" ADD COLUMN IF NOT EXISTS "context_receipt_id" uuid REFERENCES "ai_context_receipts"("id") ON DELETE set null;
      ALTER TABLE "ai_action_records" ADD COLUMN IF NOT EXISTS "repair_state" text NOT NULL DEFAULT 'unavailable';
      ALTER TABLE "ai_action_records" ADD COLUMN IF NOT EXISTS "repair_expires_at" timestamp;
      ALTER TABLE "ai_action_records" ADD COLUMN IF NOT EXISTS "repaired_at" timestamp;
      CREATE TABLE IF NOT EXISTS "ai_action_repairs" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "action_record_id" integer NOT NULL UNIQUE REFERENCES "ai_action_records"("id") ON DELETE cascade,
        "strategy" text NOT NULL,
        "payload" jsonb NOT NULL,
        "state" text NOT NULL DEFAULT 'available',
        "expires_at" timestamp NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_action_repair_state_valid" CHECK ("state" IN ('available','executing','repaired','stale','failed','expired'))
      );
      CREATE INDEX IF NOT EXISTS "ai_action_repairs_user_state_idx" ON "ai_action_repairs" ("user_id","state","created_at");
    `,
  },
  {
    id: "0103_relationship_intelligence_governance",
    sql: `
      ALTER TABLE "personal_relationships" ADD COLUMN IF NOT EXISTS "ecosystem_id" uuid DEFAULT gen_random_uuid();
      UPDATE "personal_relationships" SET "ecosystem_id" = gen_random_uuid() WHERE "ecosystem_id" IS NULL;
      ALTER TABLE "personal_relationships" ALTER COLUMN "ecosystem_id" SET NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "personal_relationships_ecosystem_id_unique" ON "personal_relationships" ("ecosystem_id");
      ALTER TABLE "relationship_interactions" ADD COLUMN IF NOT EXISTS "structured_data" jsonb NOT NULL DEFAULT '{}'::jsonb;
      CREATE TABLE IF NOT EXISTS "relationship_assessments" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "relationship_id" integer NOT NULL REFERENCES "personal_relationships"("id") ON DELETE cascade,
        "assessment_kind" text NOT NULL DEFAULT 'periodic',
        "dimensions" jsonb NOT NULL,
        "reflection" text,
        "occurred_at" timestamp NOT NULL DEFAULT now(),
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "relationship_assessment_kind_valid" CHECK ("assessment_kind" IN ('baseline','periodic','transition'))
      );
      CREATE INDEX IF NOT EXISTS "relationship_assessments_relationship_occurred_idx" ON "relationship_assessments" ("relationship_id","occurred_at");
      CREATE TABLE IF NOT EXISTS "relationship_governance_consents" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "relationship_id" integer NOT NULL REFERENCES "personal_relationships"("id") ON DELETE cascade,
        "purpose" text NOT NULL,
        "allowed_scopes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "allowed_destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "disclosure_version" text NOT NULL,
        "expires_at" timestamp NOT NULL,
        "revoked_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "relationship_consent_purpose_valid" CHECK ("purpose" IN ('ai_recommendation','ecosystem_share')),
        CONSTRAINT "relationship_consent_expiry_valid" CHECK ("expires_at" > "created_at")
      );
      CREATE INDEX IF NOT EXISTS "relationship_governance_consents_user_relationship_idx" ON "relationship_governance_consents" ("user_id","relationship_id","purpose");
      CREATE TABLE IF NOT EXISTS "relationship_ai_recommendations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "relationship_id" integer NOT NULL REFERENCES "personal_relationships"("id") ON DELETE cascade,
        "consent_id" uuid NOT NULL REFERENCES "relationship_governance_consents"("id") ON DELETE restrict,
        "model" text NOT NULL,
        "source_manifest" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "recommendations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "disclosure" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "relationship_ai_recommendations_relationship_created_idx" ON "relationship_ai_recommendations" ("relationship_id","created_at");
      CREATE TABLE IF NOT EXISTS "relationship_governance_audit" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "relationship_id" integer NOT NULL REFERENCES "personal_relationships"("id") ON DELETE cascade,
        "consent_id" uuid REFERENCES "relationship_governance_consents"("id") ON DELETE set null,
        "action" text NOT NULL,
        "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "relationship_governance_audit_user_created_idx" ON "relationship_governance_audit" ("user_id","created_at");
    `,
  },
  {
    id: "0104_food_catalog_gateway",
    sql: `
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_provider_id" text;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_external_id" text;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_dataset_version" text;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_item_version" text;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_attribution_text" text;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_attribution_url" text;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_territory" text;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_imported_at" timestamp;
      ALTER TABLE "nutrition_foods" ADD COLUMN IF NOT EXISTS "catalog_source_modified" boolean NOT NULL DEFAULT false;
      CREATE UNIQUE INDEX IF NOT EXISTS "nutrition_foods_user_catalog_item_unique_idx" ON "nutrition_foods" ("user_id", "catalog_provider_id", "catalog_external_id", "catalog_dataset_version", "catalog_item_version");
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_provider_id" text;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_external_id" text;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_dataset_version" text;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_item_version" text;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_attribution_text" text;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_attribution_url" text;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_territory" text;
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "catalog_source_modified" boolean NOT NULL DEFAULT false;
    `,
  },
  {
    id: "0105_food_catalog_portions",
    sql: `
      ALTER TABLE "nutrition_food_portions" ADD COLUMN IF NOT EXISTS "catalog_label" text;
      ALTER TABLE "nutrition_food_portions" ADD COLUMN IF NOT EXISTS "catalog_grams_per_unit" real;
      ALTER TABLE "nutrition_food_portions" ADD COLUMN IF NOT EXISTS "source_modified" boolean NOT NULL DEFAULT false;
    `,
  },
  {
    id: "0106_spreadsheet_revisions",
    sql: `
      ALTER TABLE "spreadsheets" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      ALTER TABLE "spreadsheets" DROP CONSTRAINT IF EXISTS "spreadsheets_revision_positive";
      ALTER TABLE "spreadsheets" ADD CONSTRAINT "spreadsheets_revision_positive" CHECK ("revision" > 0);
      CREATE TABLE IF NOT EXISTS "spreadsheet_revisions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "spreadsheet_id" integer NOT NULL REFERENCES "spreadsheets"("id") ON DELETE cascade,
        "revision_number" integer NOT NULL,
        "action" text NOT NULL,
        "source_revision" integer,
        "snapshot" jsonb NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "spreadsheet_revisions_revision_positive" CHECK ("revision_number" > 0),
        CONSTRAINT "spreadsheet_revisions_action_valid" CHECK ("action" IN ('created', 'updated', 'restored')),
        CONSTRAINT "spreadsheet_revisions_source_positive" CHECK ("source_revision" IS NULL OR "source_revision" > 0),
        CONSTRAINT "spreadsheet_revisions_spreadsheet_revision_unique_idx" UNIQUE ("spreadsheet_id", "revision_number")
      );
      CREATE INDEX IF NOT EXISTS "spreadsheet_revisions_user_spreadsheet_created_idx" ON "spreadsheet_revisions" ("user_id", "spreadsheet_id", "created_at");
      INSERT INTO "spreadsheet_revisions" ("user_id", "spreadsheet_id", "revision_number", "action", "snapshot", "created_at")
      SELECT "user_id", "id", "revision", 'created', jsonb_build_object('title', "title", 'description', "description", 'category', "category", 'content', "content"), COALESCE("created_at", now())
      FROM "spreadsheets"
      ON CONFLICT ("spreadsheet_id", "revision_number") DO NOTHING;
    `,
  },
  {
    id: "0107_canvas_revisions",
    sql: `
      ALTER TABLE "canvases" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      ALTER TABLE "canvases" DROP CONSTRAINT IF EXISTS "canvases_revision_positive";
      ALTER TABLE "canvases" ADD CONSTRAINT "canvases_revision_positive" CHECK ("revision" > 0);
      CREATE TABLE IF NOT EXISTS "canvas_revisions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "canvas_id" integer NOT NULL REFERENCES "canvases"("id") ON DELETE cascade,
        "revision_number" integer NOT NULL,
        "action" text NOT NULL,
        "source_revision" integer,
        "snapshot" jsonb NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "canvas_revisions_revision_positive" CHECK ("revision_number" > 0),
        CONSTRAINT "canvas_revisions_action_valid" CHECK ("action" IN ('created', 'updated', 'restored')),
        CONSTRAINT "canvas_revisions_source_positive" CHECK ("source_revision" IS NULL OR "source_revision" > 0),
        CONSTRAINT "canvas_revisions_canvas_revision_unique_idx" UNIQUE ("canvas_id", "revision_number")
      );
      CREATE INDEX IF NOT EXISTS "canvas_revisions_user_canvas_created_idx" ON "canvas_revisions" ("user_id", "canvas_id", "created_at");
      INSERT INTO "canvas_revisions" ("user_id", "canvas_id", "revision_number", "action", "snapshot", "created_at")
      SELECT "user_id", "id", "revision", 'created', jsonb_build_object('title', "title", 'description', "description", 'category', "category", 'content', "content"), COALESCE("created_at", now())
      FROM "canvases"
      ON CONFLICT ("canvas_id", "revision_number") DO NOTHING;
    `,
  },
  {
    id: "0108_workspace_search_indexes",
    sql: `
      CREATE EXTENSION IF NOT EXISTS pg_trgm;
      CREATE INDEX IF NOT EXISTS "quests_workspace_search_fts_idx" ON "quests" USING gin
        (to_tsvector('simple', COALESCE("title", '') || ' ' || COALESCE("description", '')));
      CREATE INDEX IF NOT EXISTS "quests_workspace_search_title_trgm_idx" ON "quests" USING gin ("title" gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS "documents_workspace_search_fts_idx" ON "documents" USING gin
        (to_tsvector('simple', COALESCE("title", '') || ' ' || COALESCE("description", '') || ' ' || COALESCE("content", '')));
      CREATE INDEX IF NOT EXISTS "documents_workspace_search_title_trgm_idx" ON "documents" USING gin ("title" gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS "spreadsheets_workspace_search_fts_idx" ON "spreadsheets" USING gin
        (to_tsvector('simple', COALESCE("title", '') || ' ' || COALESCE("description", '')));
      CREATE INDEX IF NOT EXISTS "spreadsheets_workspace_search_title_trgm_idx" ON "spreadsheets" USING gin ("title" gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS "canvases_workspace_search_fts_idx" ON "canvases" USING gin
        (to_tsvector('simple', COALESCE("title", '') || ' ' || COALESCE("description", '')));
      CREATE INDEX IF NOT EXISTS "canvases_workspace_search_title_trgm_idx" ON "canvases" USING gin ("title" gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS "workspace_databases_workspace_search_fts_idx" ON "workspace_databases" USING gin
        (to_tsvector('simple', COALESCE("title", '') || ' ' || COALESCE("description", '')));
      CREATE INDEX IF NOT EXISTS "workspace_databases_workspace_search_title_trgm_idx" ON "workspace_databases" USING gin ("title" gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS "contacts_workspace_search_fts_idx" ON "contacts" USING gin
        (to_tsvector('simple', COALESCE("name", '') || ' ' || COALESCE("alias", '') || ' ' || COALESCE("company", '') || ' ' || COALESCE("job_title", '')));
      CREATE INDEX IF NOT EXISTS "contacts_workspace_search_name_trgm_idx" ON "contacts" USING gin ("name" gin_trgm_ops);
    `,
  },
  {
    id: "0109_workspace_table_views",
    sql: `
      CREATE TABLE IF NOT EXISTS "workspace_table_views" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "database_id" integer NOT NULL REFERENCES "workspace_databases"("id") ON DELETE cascade,
        "name" text NOT NULL,
        "definition" jsonb NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "workspace_table_views_user_database_idx" ON "workspace_table_views" ("user_id", "database_id");
      CREATE UNIQUE INDEX IF NOT EXISTS "workspace_table_views_database_name_unique_idx" ON "workspace_table_views" ("database_id", lower("name"));
    `,
  },
  {
    id: "0110_workspace_table_revisions",
    sql: `
      ALTER TABLE "workspace_databases" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      ALTER TABLE "workspace_database_rows" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      CREATE TABLE IF NOT EXISTS "workspace_database_revisions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "database_id" integer NOT NULL REFERENCES "workspace_databases"("id") ON DELETE cascade, "revision_number" integer NOT NULL,
        "action" text NOT NULL, "source_revision" integer, "snapshot" jsonb NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workspace_database_revisions_revision_positive" CHECK ("revision_number" > 0),
        CONSTRAINT "workspace_database_revisions_action_valid" CHECK ("action" IN ('created','updated','restored')),
        CONSTRAINT "workspace_database_revisions_source_positive" CHECK ("source_revision" IS NULL OR "source_revision" > 0),
        CONSTRAINT "workspace_database_revisions_database_revision_unique_idx" UNIQUE ("database_id", "revision_number")
      );
      CREATE INDEX IF NOT EXISTS "workspace_database_revisions_user_database_created_idx" ON "workspace_database_revisions" ("user_id", "database_id", "created_at");
      CREATE TABLE IF NOT EXISTS "workspace_database_row_revisions" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "database_id" integer NOT NULL REFERENCES "workspace_databases"("id") ON DELETE cascade, "row_id" integer NOT NULL REFERENCES "workspace_database_rows"("id") ON DELETE cascade,
        "revision_number" integer NOT NULL, "action" text NOT NULL, "source_revision" integer, "snapshot" jsonb NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workspace_database_row_revisions_revision_positive" CHECK ("revision_number" > 0),
        CONSTRAINT "workspace_database_row_revisions_action_valid" CHECK ("action" IN ('created','updated','restored')),
        CONSTRAINT "workspace_database_row_revisions_source_positive" CHECK ("source_revision" IS NULL OR "source_revision" > 0),
        CONSTRAINT "workspace_database_row_revisions_row_revision_unique_idx" UNIQUE ("row_id", "revision_number")
      );
      CREATE INDEX IF NOT EXISTS "workspace_database_row_revisions_user_row_created_idx" ON "workspace_database_row_revisions" ("user_id", "row_id", "created_at");
      INSERT INTO "workspace_database_revisions" ("user_id", "database_id", "revision_number", "action", "snapshot", "created_at")
      SELECT "user_id", "id", "revision", 'created', jsonb_build_object('title', "title", 'description', "description", 'category', "category", 'favorite', "favorite", 'definition', "definition"), COALESCE("created_at", now()) FROM "workspace_databases"
      ON CONFLICT ("database_id", "revision_number") DO NOTHING;
      INSERT INTO "workspace_database_row_revisions" ("user_id", "database_id", "row_id", "revision_number", "action", "snapshot", "created_at")
      SELECT "user_id", "database_id", "id", "revision", 'created', jsonb_build_object('values', "values"), COALESCE("created_at", now()) FROM "workspace_database_rows"
      ON CONFLICT ("row_id", "revision_number") DO NOTHING;
    `,
  },
  {
    id: "0111_workspace_form_governance",
    sql: `
      ALTER TABLE "workspace_forms" ADD COLUMN IF NOT EXISTS "definition" jsonb;
      UPDATE "workspace_forms" SET "definition" = jsonb_build_object('version', 1, 'sections', jsonb_build_array(jsonb_build_object('id', 'main', 'title', 'Response details', 'description', NULL, 'fieldIds', "field_ids")), 'conditions', '[]'::jsonb) WHERE "definition" IS NULL;
      ALTER TABLE "workspace_forms" ALTER COLUMN "definition" SET NOT NULL;
      CREATE TABLE IF NOT EXISTS "workspace_form_access_grants" (
        "id" serial PRIMARY KEY NOT NULL, "public_id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade, "form_id" integer NOT NULL REFERENCES "workspace_forms"("id") ON DELETE cascade,
        "label" text NOT NULL, "token_hash" text NOT NULL, "active" boolean NOT NULL DEFAULT true, "expires_at" timestamp NOT NULL,
        "max_submissions" integer NOT NULL, "submission_count" integer NOT NULL DEFAULT 0, "last_used_at" timestamp, "revoked_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workspace_form_access_grants_public_unique" UNIQUE ("public_id"), CONSTRAINT "workspace_form_access_grants_token_unique" UNIQUE ("token_hash"),
        CONSTRAINT "workspace_form_access_grants_max_positive" CHECK ("max_submissions" > 0 AND "max_submissions" <= 10000),
        CONSTRAINT "workspace_form_access_grants_count_valid" CHECK ("submission_count" >= 0 AND "submission_count" <= "max_submissions")
      );
      CREATE INDEX IF NOT EXISTS "workspace_form_access_grants_user_form_idx" ON "workspace_form_access_grants" ("user_id", "form_id");
      CREATE INDEX IF NOT EXISTS "workspace_form_access_grants_public_idx" ON "workspace_form_access_grants" ("public_id");
      CREATE TABLE IF NOT EXISTS "workspace_form_submission_receipts" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "form_id" integer NOT NULL REFERENCES "workspace_forms"("id") ON DELETE cascade, "grant_id" integer NOT NULL REFERENCES "workspace_form_access_grants"("id") ON DELETE cascade,
        "row_id" integer NOT NULL REFERENCES "workspace_database_rows"("id") ON DELETE cascade, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workspace_form_submission_receipts_grant_row_unique_idx" UNIQUE ("grant_id", "row_id")
      );
      CREATE INDEX IF NOT EXISTS "workspace_form_submission_receipts_user_form_idx" ON "workspace_form_submission_receipts" ("user_id", "form_id");
    `,
  },
  {
    id: "0112_quests_calendar_window",
    sql: `
      CREATE INDEX IF NOT EXISTS "quests_user_calendar_window_idx"
        ON "quests" ("user_id", "start_date", "id")
        WHERE "deleted_at" IS NULL AND "start_date" IS NOT NULL;
    `,
  },
  {
    id: "0113_calendar_offline_concurrency",
    sql: `
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      ALTER TABLE "quests" ADD COLUMN IF NOT EXISTS "lifecycle_payload_hash" text;
      DO $$ BEGIN
        ALTER TABLE "quests" ADD CONSTRAINT "quests_revision_positive" CHECK ("revision" > 0);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
      CREATE OR REPLACE FUNCTION "lyfeos_bump_quest_revision"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        NEW."revision" := OLD."revision" + 1;
        NEW."updated_at" := now();
        RETURN NEW;
      END;
      $$;
      DROP TRIGGER IF EXISTS "quests_bump_revision" ON "quests";
      CREATE TRIGGER "quests_bump_revision" BEFORE UPDATE ON "quests" FOR EACH ROW EXECUTE FUNCTION "lyfeos_bump_quest_revision"();
      CREATE TABLE IF NOT EXISTS "mission_mutation_receipts" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "mutation_id" text NOT NULL,
        "payload_hash" text NOT NULL,
        "operation" text NOT NULL,
        "quest_id" integer,
        "resulting_revision" integer,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_mutation_receipts_user_mutation_unique_idx" UNIQUE("user_id", "mutation_id")
      );
      CREATE INDEX IF NOT EXISTS "mission_mutation_receipts_user_created_idx" ON "mission_mutation_receipts" ("user_id", "created_at");
    `,
  },
  {
    id: "0114_workflow_automation_recovery",
    sql: `
      ALTER TABLE "workflow_automations" ADD COLUMN IF NOT EXISTS "consecutive_failures" integer NOT NULL DEFAULT 0;
      ALTER TABLE "workflow_automations" ADD COLUMN IF NOT EXISTS "paused_at" timestamp;
      ALTER TABLE "workflow_automations" ADD COLUMN IF NOT EXISTS "pause_reason" text;
      ALTER TABLE "workflow_automation_runs" ADD COLUMN IF NOT EXISTS "definition_snapshot" jsonb;
      UPDATE "workflow_automation_runs" AS "run" SET "definition_snapshot" = "automation"."definition"
      FROM "workflow_automations" AS "automation"
      WHERE "run"."automation_id" = "automation"."id" AND "run"."definition_snapshot" IS NULL;
      CREATE TABLE IF NOT EXISTS "workflow_automation_action_receipts" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "run_id" integer NOT NULL REFERENCES "workflow_automation_runs"("id") ON DELETE cascade,
        "action_index" integer NOT NULL,
        "action_type" text NOT NULL,
        "status" text NOT NULL DEFAULT 'running',
        "expected_quest_revision" integer,
        "target_quest_id" integer REFERENCES "quests"("id") ON DELETE set null,
        "attempt_count" integer NOT NULL DEFAULT 1,
        "last_error_code" text,
        "claimed_at" timestamp NOT NULL DEFAULT now(),
        "completed_at" timestamp,
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "workflow_automation_action_receipts_index_valid" CHECK ("action_index" >= 0 AND "action_index" < 3),
        CONSTRAINT "workflow_automation_action_receipts_revision_positive" CHECK ("expected_quest_revision" IS NULL OR "expected_quest_revision" > 0),
        CONSTRAINT "workflow_automation_action_receipts_attempt_positive" CHECK ("attempt_count" > 0),
        CONSTRAINT "workflow_automation_action_receipts_status_valid" CHECK ("status" IN ('running','succeeded','failed'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "workflow_automation_action_receipts_run_action_unique_idx" ON "workflow_automation_action_receipts" ("run_id", "action_index");
      CREATE INDEX IF NOT EXISTS "workflow_automation_action_receipts_user_status_idx" ON "workflow_automation_action_receipts" ("user_id", "status", "updated_at");
    `,
  },
  {
    id: "0115_project_lifecycle_recovery",
    sql: `
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "origin" text NOT NULL DEFAULT 'native';
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "legacy_reconciled_at" timestamp;
      ALTER TABLE "kanban_boards" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp;
      UPDATE "kanban_boards" AS "project" SET "origin" = 'legacy_kanban'
      WHERE NOT EXISTS (
        SELECT 1 FROM "project_events" AS "event"
        WHERE "event"."project_id" = "project"."id" AND "event"."event_type" = 'ProjectCreated.v1'
      );
      INSERT INTO "project_events" ("user_id", "project_id", "event_type", "to_state", "aggregate_revision", "actor_source")
      SELECT "project"."user_id", "project"."id", 'ProjectImportedFromLegacyKanban.v1', "project"."state", "project"."revision", 'migration'
      FROM "kanban_boards" AS "project"
      WHERE "project"."origin" = 'legacy_kanban'
        AND NOT EXISTS (
          SELECT 1 FROM "project_events" AS "event"
          WHERE "event"."project_id" = "project"."id" AND "event"."event_type" = 'ProjectImportedFromLegacyKanban.v1'
        );
      CREATE INDEX IF NOT EXISTS "kanban_boards_user_deleted_updated_idx" ON "kanban_boards" ("user_id", "deleted_at", "updated_at");
    `,
  },
  {
    id: "0116_mission_contract_method_pack",
    sql: `
      ALTER TABLE "mission_contracts" ADD COLUMN IF NOT EXISTS "method_steps" jsonb NOT NULL DEFAULT '[]'::jsonb;
      ALTER TABLE "mission_contracts" ADD COLUMN IF NOT EXISTS "tool_requirements" jsonb NOT NULL DEFAULT '[]'::jsonb;
      DO $$ BEGIN
        ALTER TABLE "mission_contracts" ADD CONSTRAINT "mission_contracts_method_steps_valid"
          CHECK (jsonb_typeof("method_steps") = 'array' AND jsonb_array_length("method_steps") <= 12);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
      DO $$ BEGIN
        ALTER TABLE "mission_contracts" ADD CONSTRAINT "mission_contracts_tool_requirements_valid"
          CHECK (jsonb_typeof("tool_requirements") = 'array' AND jsonb_array_length("tool_requirements") <= 12);
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `,
  },
  {
    id: "0117_mission_review_native_delivery",
    sql: `
      ALTER TABLE "mission_review_invitations" ADD COLUMN IF NOT EXISTS "delivery_channel" text;
      ALTER TABLE "mission_review_invitations" ADD COLUMN IF NOT EXISTS "delivery_status" text;
      ALTER TABLE "mission_review_invitations" ADD COLUMN IF NOT EXISTS "delivery_message_id" uuid;
      ALTER TABLE "mission_review_invitations" ADD COLUMN IF NOT EXISTS "delivered_at" timestamp;
      DO $$ BEGIN
        ALTER TABLE "mission_review_invitations" ADD CONSTRAINT "mission_review_invitations_delivery_channel_valid"
          CHECK ("delivery_channel" IS NULL OR "delivery_channel" = 'native_inbox');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
      DO $$ BEGIN
        ALTER TABLE "mission_review_invitations" ADD CONSTRAINT "mission_review_invitations_delivery_status_valid"
          CHECK ("delivery_status" IS NULL OR "delivery_status" = 'delivered');
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
      DO $$ BEGIN
        ALTER TABLE "mission_review_invitations" ADD CONSTRAINT "mission_review_invitations_delivery_evidence_complete"
          CHECK (
            ("delivery_channel" IS NULL AND "delivery_status" IS NULL AND "delivery_message_id" IS NULL AND "delivered_at" IS NULL)
            OR
            ("delivery_channel" = 'native_inbox' AND "delivery_status" = 'delivered' AND "delivery_message_id" IS NOT NULL AND "delivered_at" IS NOT NULL)
          );
      EXCEPTION WHEN duplicate_object THEN NULL;
      END $$;
    `,
  },
  {
    id: "0118_mission_evidence_provider_provenance",
    sql: `
      CREATE TABLE IF NOT EXISTS "mission_evidence_provider_bindings" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "mission_evidence_id" integer NOT NULL REFERENCES "mission_evidence"("id") ON DELETE cascade,
        "provider_domain" text NOT NULL DEFAULT 'health',
        "provider_source_record_id" integer REFERENCES "health_source_records"("id") ON DELETE set null,
        "provider" text NOT NULL,
        "record_type" text NOT NULL,
        "observed_at" timestamp NOT NULL,
        "received_at" timestamp NOT NULL,
        "payload_fingerprint" text NOT NULL,
        "transform_version" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_evidence_provider_bindings_domain_valid" CHECK ("provider_domain" = 'health')
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "mission_evidence_provider_bindings_evidence_unique_idx" ON "mission_evidence_provider_bindings" ("mission_evidence_id");
      CREATE INDEX IF NOT EXISTS "mission_evidence_provider_bindings_user_created_idx" ON "mission_evidence_provider_bindings" ("user_id", "created_at");
      CREATE INDEX IF NOT EXISTS "mission_evidence_provider_bindings_source_idx" ON "mission_evidence_provider_bindings" ("provider_source_record_id");
    `,
  },
  {
    id: "0119_thread_capability_focus",
    sql: `
      ALTER TABLE "transformation_threads" ADD COLUMN IF NOT EXISTS "primary_capability_id" integer;
      UPDATE "transformation_threads" thread
      SET "primary_capability_id" = (
        SELECT node."capability_id" FROM "skill_nodes" node
        WHERE node."transformation_thread_id" = thread."id"
          AND node."user_id" = thread."user_id"
          AND node."kind" = 'primary'
          AND node."capability_id" IS NOT NULL
        ORDER BY node."id" LIMIT 1
      )
      WHERE thread."primary_capability_id" IS NULL;
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'transformation_threads_primary_capability_fk'
            AND conrelid = 'transformation_threads'::regclass
        ) THEN
          ALTER TABLE "transformation_threads"
            ADD CONSTRAINT "transformation_threads_primary_capability_fk"
            FOREIGN KEY ("primary_capability_id") REFERENCES "personal_capabilities"("id") ON DELETE set null;
        END IF;
      END $$;
      CREATE INDEX IF NOT EXISTS "transformation_threads_user_primary_capability_idx"
        ON "transformation_threads" ("user_id", "primary_capability_id", "created_at");
    `,
  },
  {
    id: "0120_mission_consequence_preflight",
    sql: `
      ALTER TABLE "mission_contracts"
        ADD COLUMN IF NOT EXISTS "contract_revision" integer NOT NULL DEFAULT 1;
      CREATE TABLE IF NOT EXISTS "mission_consequence_preflights" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "mission_contract_id" integer NOT NULL REFERENCES "mission_contracts"("id") ON DELETE cascade,
        "contract_revision" integer NOT NULL,
        "assumptions" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "affected_parties" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "scenarios" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "reversibility" text NOT NULL,
        "mitigation_plan" text NOT NULL,
        "uncertainty_note" text NOT NULL,
        "decision" text NOT NULL,
        "decision_rationale" text NOT NULL,
        "status" text NOT NULL,
        "stop_conditions_snapshot" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "acknowledged_no_authority" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_consequence_preflights_revision_valid" CHECK ("contract_revision" > 0),
        CONSTRAINT "mission_consequence_preflights_reversibility_valid" CHECK ("reversibility" IN ('reversible', 'partly_reversible', 'irreversible')),
        CONSTRAINT "mission_consequence_preflights_decision_valid" CHECK ("decision" IN ('proceed', 'revise', 'do_not_proceed')),
        CONSTRAINT "mission_consequence_preflights_status_valid" CHECK ("status" IN ('ready', 'revise', 'stopped')),
        CONSTRAINT "mission_consequence_preflights_authority_ack" CHECK ("acknowledged_no_authority" = true)
      );
      CREATE INDEX IF NOT EXISTS "mission_consequence_preflights_contract_revision_idx"
        ON "mission_consequence_preflights" ("mission_contract_id", "contract_revision", "created_at");
      CREATE INDEX IF NOT EXISTS "mission_consequence_preflights_user_created_idx"
        ON "mission_consequence_preflights" ("user_id", "created_at");
    `,
  },
  {
    id: "0121_health_insight_interpretations",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_insight_interpretations" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "insight_kind" text NOT NULL DEFAULT 'association',
        "left_series_id" text NOT NULL,
        "left_series_label" text NOT NULL,
        "right_series_id" text NOT NULL,
        "right_series_label" text NOT NULL,
        "period_days" integer NOT NULL,
        "lag_days" integer NOT NULL DEFAULT 0,
        "evidence_start" date NOT NULL,
        "evidence_end" date NOT NULL,
        "association_snapshot" jsonb NOT NULL,
        "interpretation" text NOT NULL,
        "note" text,
        "acknowledged_exploratory" boolean NOT NULL DEFAULT false,
        "client_mutation_id" text NOT NULL,
        "mutation_payload_hash" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_insight_interpretations_kind_valid" CHECK ("insight_kind" = 'association'),
        CONSTRAINT "health_insight_interpretations_period_valid" CHECK ("period_days" BETWEEN 7 AND 3650),
        CONSTRAINT "health_insight_interpretations_lag_valid" CHECK ("lag_days" BETWEEN -30 AND 30),
        CONSTRAINT "health_insight_interpretations_window_valid" CHECK ("evidence_end" >= "evidence_start"),
        CONSTRAINT "health_insight_interpretations_choice_valid" CHECK ("interpretation" IN ('worth_revisiting', 'needs_more_context', 'not_meaningful_to_me')),
        CONSTRAINT "health_insight_interpretations_note_valid" CHECK ("note" IS NULL OR char_length("note") <= 2000),
        CONSTRAINT "health_insight_interpretations_ack_valid" CHECK ("acknowledged_exploratory" = true),
        CONSTRAINT "health_insight_interpretations_user_mutation_unique_idx" UNIQUE ("user_id", "client_mutation_id")
      );
      CREATE INDEX IF NOT EXISTS "health_insight_interpretations_user_created_idx"
        ON "health_insight_interpretations" ("user_id", "created_at" DESC);
    `,
  },
  {
    id: "0122_user_identity_reconciliation",
    sql: `
      ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "avatar_url" text;
      CREATE UNIQUE INDEX IF NOT EXISTS "users_display_name_lower_unique"
        ON "users" (lower("display_name"))
        WHERE "display_name" IS NOT NULL;
    `,
  },
  {
    id: "0123_product_analytics_consent",
    sql: `
      CREATE TABLE IF NOT EXISTS "product_analytics_consents" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "subject_id" uuid NOT NULL,
        "state" text NOT NULL,
        "policy_version" text NOT NULL,
        "source" text NOT NULL DEFAULT 'profile_settings',
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "product_analytics_consents_state_valid" CHECK ("state" IN ('enabled', 'revoked')),
        CONSTRAINT "product_analytics_consents_source_valid" CHECK ("source" IN ('profile_settings', 'account_deletion'))
      );
      CREATE INDEX IF NOT EXISTS "product_analytics_consents_user_created_idx"
        ON "product_analytics_consents" ("user_id", "id" DESC);
      CREATE TABLE IF NOT EXISTS "product_analytics_deletion_queue" (
        "id" serial PRIMARY KEY,
        "subject_id" uuid NOT NULL UNIQUE,
        "requested_at" timestamp NOT NULL DEFAULT now(),
        "attempts" integer NOT NULL DEFAULT 0,
        "last_attempt_at" timestamp,
        "last_error" text,
        "completed_at" timestamp,
        CONSTRAINT "product_analytics_deletion_queue_attempts_valid" CHECK ("attempts" >= 0)
      );
      CREATE INDEX IF NOT EXISTS "product_analytics_deletion_queue_pending_idx"
        ON "product_analytics_deletion_queue" ("requested_at", "id")
        WHERE "completed_at" IS NULL;
    `,
  },
  {
    id: "0124_mission_planning_context_amendments",
    sql: `
      CREATE TABLE IF NOT EXISTS "mission_planning_context_amendments" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE cascade,
        "revision" integer NOT NULL,
        "previous_snapshot" jsonb NOT NULL,
        "snapshot" jsonb NOT NULL,
        "reason" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_planning_context_amendments_revision_valid" CHECK ("revision" > 0),
        CONSTRAINT "mission_planning_context_amendments_reason_valid" CHECK (char_length("reason") BETWEEN 3 AND 500),
        CONSTRAINT "mission_planning_context_amendments_quest_revision_unique" UNIQUE ("quest_id", "revision")
      );
      CREATE INDEX IF NOT EXISTS "mission_planning_context_amendments_user_quest_revision_idx"
        ON "mission_planning_context_amendments" ("user_id", "quest_id", "revision" DESC);
    `,
  },
  {
    id: "0125_cross_domain_hypotheses",
    sql: `
      CREATE TABLE IF NOT EXISTS "hypothesis_domain_consents" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "domain" text NOT NULL,
        "state" text NOT NULL,
        "policy_version" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "hypothesis_domain_consents_domain_valid" CHECK ("domain" IN ('missions', 'daily_state', 'health')),
        CONSTRAINT "hypothesis_domain_consents_state_valid" CHECK ("state" IN ('enabled', 'revoked'))
      );
      CREATE INDEX IF NOT EXISTS "hypothesis_domain_consents_user_domain_created_idx"
        ON "hypothesis_domain_consents" ("user_id", "domain", "id" DESC);

      CREATE TABLE IF NOT EXISTS "cross_domain_hypotheses" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "title" text NOT NULL,
        "left_signal_id" text NOT NULL,
        "right_signal_id" text NOT NULL,
        "period_days" integer NOT NULL,
        "lag_days" integer NOT NULL DEFAULT 0,
        "time_zone" text NOT NULL,
        "status" text NOT NULL DEFAULT 'active',
        "revision" integer NOT NULL DEFAULT 1,
        "calculation_state" text NOT NULL DEFAULT 'idle',
        "last_error_code" text,
        "next_calculation_at" timestamp NOT NULL DEFAULT now(),
        "last_calculated_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "cross_domain_hypotheses_title_valid" CHECK (char_length("title") BETWEEN 3 AND 120),
        CONSTRAINT "cross_domain_hypotheses_signals_different" CHECK ("left_signal_id" <> "right_signal_id"),
        CONSTRAINT "cross_domain_hypotheses_period_valid" CHECK ("period_days" IN (14, 30, 60, 90, 180, 365)),
        CONSTRAINT "cross_domain_hypotheses_lag_valid" CHECK ("lag_days" BETWEEN -14 AND 14),
        CONSTRAINT "cross_domain_hypotheses_status_valid" CHECK ("status" IN ('active', 'paused')),
        CONSTRAINT "cross_domain_hypotheses_calculation_state_valid" CHECK ("calculation_state" IN ('idle', 'running', 'failed')),
        CONSTRAINT "cross_domain_hypotheses_revision_valid" CHECK ("revision" > 0)
      );
      CREATE INDEX IF NOT EXISTS "cross_domain_hypotheses_user_updated_idx"
        ON "cross_domain_hypotheses" ("user_id", "updated_at" DESC);
      CREATE INDEX IF NOT EXISTS "cross_domain_hypotheses_due_idx"
        ON "cross_domain_hypotheses" ("next_calculation_at", "id") WHERE "status" = 'active';

      CREATE TABLE IF NOT EXISTS "cross_domain_hypothesis_snapshots" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "hypothesis_id" integer NOT NULL REFERENCES "cross_domain_hypotheses"("id") ON DELETE cascade,
        "definition_revision" integer NOT NULL,
        "calculation_version" text NOT NULL,
        "evidence_start" date NOT NULL,
        "evidence_end" date NOT NULL,
        "result" jsonb NOT NULL,
        "left_quality" jsonb NOT NULL,
        "right_quality" jsonb NOT NULL,
        "data_fingerprint" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "cross_domain_hypothesis_snapshots_revision_valid" CHECK ("definition_revision" > 0),
        CONSTRAINT "cross_domain_hypothesis_snapshots_window_valid" CHECK ("evidence_end" >= "evidence_start"),
        CONSTRAINT "cross_domain_hypothesis_snapshots_fingerprint_unique" UNIQUE ("hypothesis_id", "definition_revision", "evidence_end", "data_fingerprint")
      );
      CREATE INDEX IF NOT EXISTS "cross_domain_hypothesis_snapshots_user_hypothesis_created_idx"
        ON "cross_domain_hypothesis_snapshots" ("user_id", "hypothesis_id", "created_at" DESC);

      CREATE TABLE IF NOT EXISTS "cross_domain_hypothesis_interpretations" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "hypothesis_id" integer NOT NULL REFERENCES "cross_domain_hypotheses"("id") ON DELETE cascade,
        "snapshot_id" integer NOT NULL REFERENCES "cross_domain_hypothesis_snapshots"("id") ON DELETE cascade,
        "interpretation" text NOT NULL,
        "note" text,
        "acknowledged_exploratory" boolean NOT NULL DEFAULT false,
        "client_mutation_id" text NOT NULL,
        "mutation_payload_hash" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "cross_domain_hypothesis_interpretations_choice_valid" CHECK ("interpretation" IN ('worth_revisiting', 'needs_more_context', 'not_meaningful_to_me')),
        CONSTRAINT "cross_domain_hypothesis_interpretations_note_valid" CHECK ("note" IS NULL OR char_length("note") <= 2000),
        CONSTRAINT "cross_domain_hypothesis_interpretations_ack_valid" CHECK ("acknowledged_exploratory" = true),
        CONSTRAINT "cross_domain_hypothesis_interpretations_user_mutation_unique" UNIQUE ("user_id", "client_mutation_id")
      );
      CREATE INDEX IF NOT EXISTS "cross_domain_hypothesis_interpretations_user_hypothesis_created_idx"
        ON "cross_domain_hypothesis_interpretations" ("user_id", "hypothesis_id", "created_at" DESC);
    `,
  },
  {
    id: "0126_scheduled_workflow_automations",
    sql: `
      ALTER TABLE "workflow_automations" ADD COLUMN IF NOT EXISTS "schedule_next_run_at" timestamptz;
      ALTER TABLE "workflow_automations" ADD COLUMN IF NOT EXISTS "schedule_last_scheduled_for" timestamptz;
      ALTER TABLE "workflow_automations" ADD COLUMN IF NOT EXISTS "schedule_occurrences_run" integer NOT NULL DEFAULT 0;
      ALTER TABLE "workflow_automations" ADD COLUMN IF NOT EXISTS "schedule_claimed_at" timestamptz;
      ALTER TABLE "workflow_automation_runs" ADD COLUMN IF NOT EXISTS "trigger_context" jsonb;
      ALTER TABLE "workflow_automations" DROP CONSTRAINT IF EXISTS "workflow_automations_schedule_occurrences_valid";
      ALTER TABLE "workflow_automations" ADD CONSTRAINT "workflow_automations_schedule_occurrences_valid" CHECK ("schedule_occurrences_run" >= 0 AND "schedule_occurrences_run" <= 365);
      CREATE INDEX IF NOT EXISTS "workflow_automations_schedule_due_idx"
        ON "workflow_automations" ("schedule_next_run_at", "id")
        WHERE "enabled" = true AND "schedule_next_run_at" IS NOT NULL;
    `,
  },
  {
    id: "0127_distributed_request_rate_limits",
    sql: `
      CREATE TABLE IF NOT EXISTS "request_rate_limits" (
        "bucket_hash" text PRIMARY KEY,
        "window_start" timestamptz NOT NULL,
        "request_count" integer NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "request_rate_limits_count_valid" CHECK ("request_count" > 0),
        CONSTRAINT "request_rate_limits_window_valid" CHECK ("expires_at" > "window_start")
      );
      CREATE INDEX IF NOT EXISTS "request_rate_limits_expires_idx"
        ON "request_rate_limits" ("expires_at");
    `,
  },
  {
    id: "0128_umh_outbox_leases",
    sql: `
      CREATE TABLE IF NOT EXISTS "umh_federation_installations" (
        "id" serial PRIMARY KEY NOT NULL,
        "installation_id" text NOT NULL,
        "tenant_id" text NOT NULL,
        "key_id" text NOT NULL,
        "enabled" boolean DEFAULT true NOT NULL,
        "created_at" timestamp DEFAULT now() NOT NULL,
        "updated_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "umh_federation_installations_installation_id_unique" UNIQUE("installation_id")
      );
      CREATE TABLE IF NOT EXISTS "umh_inbound_commands" (
        "id" serial PRIMARY KEY NOT NULL,
        "command_id" text NOT NULL,
        "nonce" text NOT NULL,
        "installation_id" text NOT NULL,
        "tenant_id" text NOT NULL,
        "local_user_id" integer NOT NULL,
        "capability" text NOT NULL,
        "idempotency_key" text NOT NULL,
        "payload_hash" text NOT NULL,
        "status" text DEFAULT 'received' NOT NULL,
        "outcome" jsonb,
        "received_at" timestamp DEFAULT now() NOT NULL,
        "completed_at" timestamp,
        CONSTRAINT "umh_inbound_commands_command_id_unique" UNIQUE("command_id"),
        CONSTRAINT "umh_inbound_commands_nonce_unique" UNIQUE("nonce"),
        CONSTRAINT "umh_inbound_commands_local_user_id_users_id_fk"
          FOREIGN KEY ("local_user_id") REFERENCES "public"."users"("id")
      );
      CREATE TABLE IF NOT EXISTS "umh_approval_requests" (
        "id" serial PRIMARY KEY NOT NULL,
        "command_id" text NOT NULL,
        "risk" text NOT NULL,
        "state" text DEFAULT 'not_required' NOT NULL,
        "rationale" text,
        "requested_at" timestamp DEFAULT now() NOT NULL,
        "resolved_at" timestamp,
        CONSTRAINT "umh_approval_requests_command_id_umh_inbound_commands_command_id_fk"
          FOREIGN KEY ("command_id") REFERENCES "public"."umh_inbound_commands"("command_id")
      );
      CREATE TABLE IF NOT EXISTS "umh_audit_records" (
        "id" serial PRIMARY KEY NOT NULL,
        "command_id" text,
        "action" text NOT NULL,
        "actor_type" text NOT NULL,
        "actor_id" text NOT NULL,
        "local_user_id" integer,
        "correlation_id" text,
        "details" jsonb DEFAULT '{}'::jsonb NOT NULL,
        "occurred_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "umh_audit_records_command_id_umh_inbound_commands_command_id_fk"
          FOREIGN KEY ("command_id") REFERENCES "public"."umh_inbound_commands"("command_id"),
        CONSTRAINT "umh_audit_records_local_user_id_users_id_fk"
          FOREIGN KEY ("local_user_id") REFERENCES "public"."users"("id")
      );
      CREATE TABLE IF NOT EXISTS "umh_outbox_events" (
        "id" serial PRIMARY KEY NOT NULL,
        "event_id" text NOT NULL,
        "event_type" text NOT NULL,
        "aggregate_type" text NOT NULL,
        "aggregate_id" text NOT NULL,
        "payload" jsonb NOT NULL,
        "status" text DEFAULT 'pending' NOT NULL,
        "attempts" integer DEFAULT 0 NOT NULL,
        "next_attempt_at" timestamptz DEFAULT now() NOT NULL,
        "lease_token" text,
        "leased_until" timestamptz,
        "delivered_at" timestamptz,
        "last_error" text,
        "created_at" timestamptz DEFAULT now() NOT NULL,
        CONSTRAINT "umh_outbox_events_event_id_unique" UNIQUE("event_id")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "umh_command_idempotency_idx"
        ON "umh_inbound_commands" ("installation_id", "local_user_id", "capability", "idempotency_key");
      ALTER TABLE "umh_outbox_events"
        ADD COLUMN IF NOT EXISTS "lease_token" text,
        ADD COLUMN IF NOT EXISTS "leased_until" timestamptz;
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'umh_outbox_events'
            AND column_name = 'next_attempt_at'
            AND data_type = 'timestamp without time zone'
        ) THEN
          ALTER TABLE "umh_outbox_events"
            ALTER COLUMN "next_attempt_at" TYPE timestamptz USING "next_attempt_at" AT TIME ZONE 'UTC',
            ALTER COLUMN "delivered_at" TYPE timestamptz USING "delivered_at" AT TIME ZONE 'UTC',
            ALTER COLUMN "created_at" TYPE timestamptz USING "created_at" AT TIME ZONE 'UTC';
        END IF;
      END $$;
      UPDATE "umh_outbox_events"
      SET "status" = 'retry', "lease_token" = NULL, "leased_until" = NULL
      WHERE "status" = 'processing';
      ALTER TABLE "umh_outbox_events" DROP CONSTRAINT IF EXISTS "umh_outbox_events_status_valid";
      ALTER TABLE "umh_outbox_events"
        ADD CONSTRAINT "umh_outbox_events_status_valid"
        CHECK ("status" IN ('pending', 'processing', 'retry', 'delivered', 'failed'));
      ALTER TABLE "umh_outbox_events" DROP CONSTRAINT IF EXISTS "umh_outbox_events_lease_valid";
      ALTER TABLE "umh_outbox_events"
        ADD CONSTRAINT "umh_outbox_events_lease_valid"
        CHECK (
          ("status" = 'processing' AND "lease_token" IS NOT NULL AND "leased_until" IS NOT NULL)
          OR
          ("status" <> 'processing' AND "lease_token" IS NULL AND "leased_until" IS NULL)
        );
      CREATE INDEX IF NOT EXISTS "umh_outbox_events_delivery_due_idx"
        ON "umh_outbox_events" ("next_attempt_at", "id")
        WHERE "status" IN ('pending', 'retry', 'processing');
    `,
  },
  {
    id: "0129_personal_finance_foundation",
    sql: `
      CREATE TABLE IF NOT EXISTS "finance_accounts" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" varchar(120) NOT NULL,
        "account_type" text NOT NULL,
        "currency" varchar(3) NOT NULL,
        "balance_minor" bigint NOT NULL DEFAULT 0,
        "include_in_net_worth" boolean NOT NULL DEFAULT true,
        "source" text NOT NULL DEFAULT 'manual',
        "provider_account_ref" text,
        "status" text NOT NULL DEFAULT 'active',
        "version" integer NOT NULL DEFAULT 1,
        "balance_updated_at" timestamp NOT NULL DEFAULT now(),
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "finance_accounts_type_valid" CHECK ("account_type" IN ('cash','checking','savings','investment','property','credit','loan','other_asset','other_liability')),
        CONSTRAINT "finance_accounts_currency_valid" CHECK ("currency" ~ '^[A-Z]{3}$'),
        CONSTRAINT "finance_accounts_source_valid" CHECK ("source" IN ('manual','plaid','import')),
        CONSTRAINT "finance_accounts_status_valid" CHECK ("status" IN ('active','closed')),
        CONSTRAINT "finance_accounts_version_valid" CHECK ("version" > 0)
      );
      CREATE INDEX IF NOT EXISTS "finance_accounts_user_status_idx" ON "finance_accounts" ("user_id", "status");
      CREATE UNIQUE INDEX IF NOT EXISTS "finance_accounts_user_provider_ref_unique_idx" ON "finance_accounts" ("user_id", "source", "provider_account_ref") WHERE "provider_account_ref" IS NOT NULL;
      CREATE TABLE IF NOT EXISTS "finance_balance_snapshots" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "account_id" integer NOT NULL REFERENCES "finance_accounts"("id") ON DELETE CASCADE,
        "balance_minor" bigint NOT NULL,
        "currency" varchar(3) NOT NULL,
        "source" text NOT NULL DEFAULT 'manual',
        "observed_at" timestamp NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "finance_balance_snapshots_currency_valid" CHECK ("currency" ~ '^[A-Z]{3}$'),
        CONSTRAINT "finance_balance_snapshots_source_valid" CHECK ("source" IN ('manual','plaid','import'))
      );
      CREATE INDEX IF NOT EXISTS "finance_balance_snapshots_user_currency_observed_idx" ON "finance_balance_snapshots" ("user_id", "currency", "observed_at");
      CREATE TABLE IF NOT EXISTS "finance_transactions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "account_id" integer NOT NULL REFERENCES "finance_accounts"("id") ON DELETE CASCADE,
        "amount_minor" bigint NOT NULL,
        "currency" varchar(3) NOT NULL,
        "transaction_date" date NOT NULL,
        "description" varchar(240) NOT NULL,
        "category" varchar(80) NOT NULL,
        "status" text NOT NULL DEFAULT 'posted',
        "source" text NOT NULL DEFAULT 'manual',
        "provider_transaction_ref" text,
        "client_mutation_id" text,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "finance_transactions_amount_valid" CHECK ("amount_minor" <> 0),
        CONSTRAINT "finance_transactions_currency_valid" CHECK ("currency" ~ '^[A-Z]{3}$'),
        CONSTRAINT "finance_transactions_status_valid" CHECK ("status" IN ('pending','posted')),
        CONSTRAINT "finance_transactions_source_valid" CHECK ("source" IN ('manual','plaid','import')),
        CONSTRAINT "finance_transactions_version_valid" CHECK ("version" > 0)
      );
      CREATE INDEX IF NOT EXISTS "finance_transactions_user_date_idx" ON "finance_transactions" ("user_id", "transaction_date" DESC, "id" DESC);
      CREATE INDEX IF NOT EXISTS "finance_transactions_user_account_date_idx" ON "finance_transactions" ("user_id", "account_id", "transaction_date" DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS "finance_transactions_user_mutation_unique_idx" ON "finance_transactions" ("user_id", "client_mutation_id") WHERE "client_mutation_id" IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "finance_transactions_user_provider_ref_unique_idx" ON "finance_transactions" ("user_id", "source", "provider_transaction_ref") WHERE "provider_transaction_ref" IS NOT NULL;
      CREATE TABLE IF NOT EXISTS "finance_budgets" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "month" date NOT NULL,
        "category" varchar(80) NOT NULL,
        "currency" varchar(3) NOT NULL,
        "limit_minor" bigint NOT NULL,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "finance_budgets_month_valid" CHECK (date_trunc('month', "month"::timestamp)::date = "month"),
        CONSTRAINT "finance_budgets_currency_valid" CHECK ("currency" ~ '^[A-Z]{3}$'),
        CONSTRAINT "finance_budgets_limit_valid" CHECK ("limit_minor" > 0),
        CONSTRAINT "finance_budgets_version_valid" CHECK ("version" > 0),
        CONSTRAINT "finance_budgets_user_month_category_currency_unique" UNIQUE ("user_id", "month", "category", "currency")
      );
      CREATE TABLE IF NOT EXISTS "finance_goals" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" varchar(120) NOT NULL,
        "goal_type" text NOT NULL,
        "currency" varchar(3) NOT NULL,
        "target_minor" bigint NOT NULL,
        "current_minor" bigint NOT NULL DEFAULT 0,
        "target_date" date,
        "status" text NOT NULL DEFAULT 'active',
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "finance_goals_type_valid" CHECK ("goal_type" IN ('savings','emergency_fund','debt_paydown','net_worth','other')),
        CONSTRAINT "finance_goals_currency_valid" CHECK ("currency" ~ '^[A-Z]{3}$'),
        CONSTRAINT "finance_goals_target_valid" CHECK ("target_minor" > 0),
        CONSTRAINT "finance_goals_current_valid" CHECK ("current_minor" >= 0),
        CONSTRAINT "finance_goals_status_valid" CHECK ("status" IN ('active','completed','archived')),
        CONSTRAINT "finance_goals_version_valid" CHECK ("version" > 0)
      );
      CREATE INDEX IF NOT EXISTS "finance_goals_user_status_idx" ON "finance_goals" ("user_id", "status");
    `,
  },
  {
    id: "0130_health_provider_credential_vault",
    sql: `
      CREATE TABLE IF NOT EXISTS "health_provider_credentials" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "connection_id" integer NOT NULL REFERENCES "health_connections"("id") ON DELETE CASCADE,
        "provider" text NOT NULL,
        "ciphertext" text NOT NULL,
        "iv" varchar(24) NOT NULL,
        "auth_tag" varchar(32) NOT NULL,
        "key_version" varchar(40) NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "health_provider_credentials_connection_unique" UNIQUE ("connection_id")
      );
      CREATE INDEX IF NOT EXISTS "health_provider_credentials_user_provider_idx" ON "health_provider_credentials" ("user_id", "provider");
    `,
  },
  {
    id: "0131_integration_provider_credential_vault",
    sql: `
      ALTER TABLE "integrations" ADD COLUMN IF NOT EXISTS "credential_ref" text;
      CREATE TABLE IF NOT EXISTS "integration_provider_credentials" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "integration_id" integer NOT NULL REFERENCES "integrations"("id") ON DELETE CASCADE,
        "provider" text NOT NULL,
        "ciphertext" text NOT NULL,
        "iv" varchar(24) NOT NULL,
        "auth_tag" varchar(32) NOT NULL,
        "key_version" varchar(40) NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "integration_provider_credentials_integration_unique" UNIQUE ("integration_id")
      );
      CREATE INDEX IF NOT EXISTS "integration_provider_credentials_user_provider_idx" ON "integration_provider_credentials" ("user_id", "provider");
      ALTER TABLE "health_connection_audits" DROP CONSTRAINT IF EXISTS "health_connection_audits_action_valid";
      ALTER TABLE "health_connection_audits" ADD CONSTRAINT "health_connection_audits_action_valid" CHECK ("action" IN ('consent_intent_created', 'authorized', 'credential_rotated', 'provider_revoke_attempted', 'paused', 'resumed', 'retry_requested', 'revoked', 'cancelled', 'imports_deleted', 'source_priority_updated'));
    `,
  },
  {
    id: "0132_ai_voice_sessions",
    sql: `
      CREATE TABLE IF NOT EXISTS "ai_voice_sessions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "conversation_id" integer REFERENCES "conversations"("id") ON DELETE SET NULL,
        "title" varchar(160) NOT NULL,
        "purpose" text NOT NULL DEFAULT 'command',
        "status" text NOT NULL DEFAULT 'active',
        "summary_method" text,
        "summary" text,
        "key_points" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "action_items" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "transcript_started_at" timestamp NOT NULL DEFAULT now(),
        "ended_at" timestamp,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_voice_sessions_purpose_valid" CHECK ("purpose" IN ('command','planning','reflection','problem_solving','meeting')),
        CONSTRAINT "ai_voice_sessions_status_valid" CHECK ("status" IN ('active','completed','cancelled')),
        CONSTRAINT "ai_voice_sessions_summary_method_valid" CHECK ("summary_method" IS NULL OR "summary_method" IN ('extractive_v1','provider_v1','user')),
        CONSTRAINT "ai_voice_sessions_version_valid" CHECK ("version" > 0)
      );
      CREATE INDEX IF NOT EXISTS "ai_voice_sessions_user_created_idx" ON "ai_voice_sessions" ("user_id", "created_at");
      CREATE INDEX IF NOT EXISTS "ai_voice_sessions_user_status_idx" ON "ai_voice_sessions" ("user_id", "status");
      CREATE TABLE IF NOT EXISTS "ai_voice_session_segments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "session_id" uuid NOT NULL REFERENCES "ai_voice_sessions"("id") ON DELETE CASCADE,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "speaker" text NOT NULL,
        "transcript" text NOT NULL,
        "source" text NOT NULL,
        "idempotency_key" uuid NOT NULL,
        "occurred_at" timestamp NOT NULL DEFAULT now(),
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_voice_segments_speaker_valid" CHECK ("speaker" IN ('user','assistant')),
        CONSTRAINT "ai_voice_segments_source_valid" CHECK ("source" IN ('browser_speech','typed','assistant')),
        CONSTRAINT "ai_voice_segments_transcript_valid" CHECK (char_length("transcript") BETWEEN 1 AND 12000),
        CONSTRAINT "ai_voice_segments_session_idempotency_unique" UNIQUE ("session_id", "idempotency_key")
      );
      CREATE INDEX IF NOT EXISTS "ai_voice_segments_session_occurred_idx" ON "ai_voice_session_segments" ("session_id", "occurred_at", "id");
      CREATE INDEX IF NOT EXISTS "ai_voice_segments_user_created_idx" ON "ai_voice_session_segments" ("user_id", "created_at");
    `,
  },
  {
    id: "0133_ai_orchestration",
    sql: `
      CREATE TABLE IF NOT EXISTS "ai_orchestration_runs" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "objective" text NOT NULL,
        "context_text" text,
        "status" text NOT NULL DEFAULT 'draft',
        "requested_agents" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "allowed_domains" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "capability_snapshot" jsonb NOT NULL DEFAULT '{"externalAccess":false,"mutations":false,"externalSend":false}'::jsonb,
        "source_manifest" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "provider" text,
        "model" text,
        "failure_code" text,
        "version" integer NOT NULL DEFAULT 1,
        "approved_at" timestamp,
        "started_at" timestamp,
        "completed_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_orchestration_runs_status_valid" CHECK ("status" IN ('draft','approved','running','completed','cancelled','failed')),
        CONSTRAINT "ai_orchestration_runs_objective_valid" CHECK (char_length("objective") BETWEEN 3 AND 4000),
        CONSTRAINT "ai_orchestration_runs_context_valid" CHECK ("context_text" IS NULL OR char_length("context_text") <= 12000),
        CONSTRAINT "ai_orchestration_runs_version_valid" CHECK ("version" > 0)
      );
      CREATE INDEX IF NOT EXISTS "ai_orchestration_runs_user_created_idx" ON "ai_orchestration_runs" ("user_id", "created_at");
      CREATE INDEX IF NOT EXISTS "ai_orchestration_runs_user_status_idx" ON "ai_orchestration_runs" ("user_id", "status");
      CREATE TABLE IF NOT EXISTS "ai_orchestration_steps" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "run_id" uuid NOT NULL REFERENCES "ai_orchestration_runs"("id") ON DELETE CASCADE,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "step_order" integer NOT NULL,
        "agent_kind" text NOT NULL,
        "instruction" text NOT NULL,
        "status" text NOT NULL DEFAULT 'pending',
        "output" text,
        "provider" text,
        "model" text,
        "started_at" timestamp,
        "completed_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_orchestration_steps_agent_valid" CHECK ("agent_kind" IN ('research','scheduling','content','analysis','integration')),
        CONSTRAINT "ai_orchestration_steps_status_valid" CHECK ("status" IN ('pending','running','completed','failed','cancelled')),
        CONSTRAINT "ai_orchestration_steps_order_valid" CHECK ("step_order" BETWEEN 1 AND 5),
        CONSTRAINT "ai_orchestration_steps_instruction_valid" CHECK (char_length("instruction") BETWEEN 3 AND 2000),
        CONSTRAINT "ai_orchestration_steps_run_order_unique" UNIQUE ("run_id", "step_order")
      );
      CREATE INDEX IF NOT EXISTS "ai_orchestration_steps_user_created_idx" ON "ai_orchestration_steps" ("user_id", "created_at");
    `,
  },
  {
    id: "0134_web_push",
    sql: `
      ALTER TABLE "push_subscriptions"
        ADD COLUMN IF NOT EXISTS "endpoint" text,
        ADD COLUMN IF NOT EXISTS "p256dh" text,
        ADD COLUMN IF NOT EXISTS "auth" text,
        ADD COLUMN IF NOT EXISTS "expiration_time" timestamp,
        ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'active',
        ADD COLUMN IF NOT EXISTS "user_agent" varchar(300),
        ADD COLUMN IF NOT EXISTS "last_success_at" timestamp,
        ADD COLUMN IF NOT EXISTS "last_failure_at" timestamp,
        ADD COLUMN IF NOT EXISTS "failure_count" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "updated_at" timestamp NOT NULL DEFAULT now();
      ALTER TABLE "push_subscriptions" DROP CONSTRAINT IF EXISTS "push_subscriptions_status_valid";
      ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_status_valid" CHECK ("status" IN ('active','expired','revoked','failed'));
      ALTER TABLE "push_subscriptions" DROP CONSTRAINT IF EXISTS "push_subscriptions_web_shape_valid";
      ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_web_shape_valid" CHECK (
        ("endpoint" IS NULL AND "p256dh" IS NULL AND "auth" IS NULL)
        OR
        ("endpoint" IS NOT NULL AND "endpoint" ~ '^https://' AND char_length("endpoint") <= 2048 AND "p256dh" IS NOT NULL AND char_length("p256dh") BETWEEN 20 AND 300 AND "auth" IS NOT NULL AND char_length("auth") BETWEEN 8 AND 200)
      );
      ALTER TABLE "push_subscriptions" DROP CONSTRAINT IF EXISTS "push_subscriptions_failure_count_valid";
      ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_failure_count_valid" CHECK ("failure_count" >= 0);
      UPDATE "push_subscriptions" SET "status" = 'revoked', "updated_at" = now() WHERE "endpoint" IS NULL;
      ALTER TABLE "push_subscriptions" DROP CONSTRAINT IF EXISTS "push_subscriptions_user_id_users_id_fk";
      ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;
      CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_unique_idx" ON "push_subscriptions" ("endpoint") WHERE "endpoint" IS NOT NULL;
      CREATE INDEX IF NOT EXISTS "push_subscriptions_user_status_idx" ON "push_subscriptions" ("user_id", "status");
    `,
  },
  {
    id: "0135_installation_branding",
    sql: `
      CREATE TABLE IF NOT EXISTS "lyfeos_installations" (
        "id" text PRIMARY KEY NOT NULL, "product_key" text NOT NULL DEFAULT 'lyfeos', "product_owner" text NOT NULL DEFAULT 'OST', "status" text NOT NULL DEFAULT 'active', "current_brand_revision" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "lyfeos_installations_identity_valid" CHECK ("product_key" = 'lyfeos' AND "product_owner" = 'OST'), CONSTRAINT "lyfeos_installations_status_valid" CHECK ("status" IN ('active','suspended','terminated')), CONSTRAINT "lyfeos_installations_revision_positive" CHECK ("current_brand_revision" > 0)
      );
      CREATE TABLE IF NOT EXISTS "installation_brand_revisions" (
        "id" serial PRIMARY KEY NOT NULL, "installation_id" text NOT NULL REFERENCES "lyfeos_installations"("id") ON DELETE CASCADE, "revision" integer NOT NULL, "brand" jsonb NOT NULL, "actor_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL, "reason" text NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "installation_brand_revisions_installation_revision_unique" UNIQUE ("installation_id", "revision"), CONSTRAINT "installation_brand_revisions_revision_positive" CHECK ("revision" > 0)
      );
      CREATE TABLE IF NOT EXISTS "installation_domain_bindings" (
        "id" serial PRIMARY KEY NOT NULL, "installation_id" text NOT NULL REFERENCES "lyfeos_installations"("id") ON DELETE CASCADE, "hostname" text NOT NULL, "status" text NOT NULL DEFAULT 'pending', "verification_token_hash" text, "verified_at" timestamp, "revoked_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "installation_domain_bindings_status_valid" CHECK ("status" IN ('pending','verified','revoked')), CONSTRAINT "installation_domain_bindings_hostname_valid" CHECK ("hostname" = lower("hostname") AND char_length("hostname") BETWEEN 4 AND 253)
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "installation_domain_bindings_hostname_unique_idx" ON "installation_domain_bindings" (lower("hostname"));
      CREATE INDEX IF NOT EXISTS "installation_domain_bindings_installation_status_idx" ON "installation_domain_bindings" ("installation_id", "status");
      CREATE TABLE IF NOT EXISTS "installation_admin_grants" (
        "id" serial PRIMARY KEY NOT NULL, "installation_id" text NOT NULL REFERENCES "lyfeos_installations"("id") ON DELETE CASCADE, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "role" text NOT NULL DEFAULT 'brand_admin', "status" text NOT NULL DEFAULT 'active', "created_at" timestamp NOT NULL DEFAULT now(), "revoked_at" timestamp,
        CONSTRAINT "installation_admin_grants_installation_user_unique" UNIQUE ("installation_id", "user_id"), CONSTRAINT "installation_admin_grants_role_valid" CHECK ("role" IN ('brand_admin','installation_owner')), CONSTRAINT "installation_admin_grants_status_valid" CHECK ("status" IN ('active','revoked'))
      );
      CREATE TABLE IF NOT EXISTS "installation_audit_events" (
        "id" serial PRIMARY KEY NOT NULL, "installation_id" text NOT NULL REFERENCES "lyfeos_installations"("id") ON DELETE CASCADE, "actor_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL, "action" text NOT NULL, "subject_type" text NOT NULL, "subject_id" text, "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "installation_audit_events_installation_created_idx" ON "installation_audit_events" ("installation_id", "created_at");
      INSERT INTO "lyfeos_installations" ("id") VALUES ('default') ON CONFLICT ("id") DO NOTHING;
      INSERT INTO "installation_brand_revisions" ("installation_id", "revision", "brand", "reason") VALUES ('default', 1, '{"productName":"LyfeOS","shortName":"LyfeOS","accentColor":"#00e0ff","supportUrl":"https://lyfeos.net"}'::jsonb, 'OST default installation') ON CONFLICT ("installation_id", "revision") DO NOTHING;
      INSERT INTO "installation_domain_bindings" ("installation_id", "hostname", "status", "verified_at") VALUES ('default', 'lyfeos.net', 'verified', now()), ('default', 'www.lyfeos.net', 'verified', now()), ('default', 'lyfeos-app.fly.dev', 'verified', now()) ON CONFLICT (lower("hostname")) DO NOTHING;
    `,
  },
  {
    id: "0136_consent_bound_collaboration",
    sql: `
      CREATE TABLE IF NOT EXISTS "collaboration_workspaces" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "owner_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "name" text NOT NULL, "purpose" text NOT NULL, "status" text NOT NULL DEFAULT 'active', "revision" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "collaboration_workspaces_name_valid" CHECK (char_length("name") BETWEEN 2 AND 80), CONSTRAINT "collaboration_workspaces_purpose_valid" CHECK (char_length("purpose") BETWEEN 3 AND 280), CONSTRAINT "collaboration_workspaces_status_valid" CHECK ("status" IN ('active','archived')), CONSTRAINT "collaboration_workspaces_revision_valid" CHECK ("revision" > 0)
      );
      CREATE INDEX IF NOT EXISTS "collaboration_workspaces_owner_updated_idx" ON "collaboration_workspaces" ("owner_user_id", "updated_at");
      CREATE TABLE IF NOT EXISTS "collaboration_memberships" (
        "id" serial PRIMARY KEY NOT NULL, "workspace_id" uuid NOT NULL REFERENCES "collaboration_workspaces"("id") ON DELETE CASCADE, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "invited_by_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL, "role" text NOT NULL, "status" text NOT NULL DEFAULT 'invited', "invitation_purpose" text NOT NULL, "accepted_at" timestamp, "revoked_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "collaboration_memberships_workspace_user_unique" UNIQUE ("workspace_id", "user_id"), CONSTRAINT "collaboration_memberships_role_valid" CHECK ("role" IN ('owner','coach','collaborator')), CONSTRAINT "collaboration_memberships_status_valid" CHECK ("status" IN ('invited','active','declined','revoked','left')), CONSTRAINT "collaboration_memberships_purpose_valid" CHECK (char_length("invitation_purpose") BETWEEN 3 AND 280)
      );
      CREATE INDEX IF NOT EXISTS "collaboration_memberships_user_status_idx" ON "collaboration_memberships" ("user_id", "status", "updated_at");
      CREATE INDEX IF NOT EXISTS "collaboration_memberships_workspace_status_idx" ON "collaboration_memberships" ("workspace_id", "status");
      CREATE TABLE IF NOT EXISTS "collaboration_visibility_grants" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "workspace_id" uuid NOT NULL REFERENCES "collaboration_workspaces"("id") ON DELETE CASCADE, "owner_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "grantee_user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "subject_type" text NOT NULL, "subject_id" integer NOT NULL, "scopes" jsonb NOT NULL DEFAULT '[]'::jsonb, "purpose" text NOT NULL, "status" text NOT NULL DEFAULT 'active', "expires_at" timestamp NOT NULL, "revoked_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "collaboration_visibility_grants_subject_valid" CHECK ("subject_type" IN ('mission','thread')), CONSTRAINT "collaboration_visibility_grants_status_valid" CHECK ("status" IN ('active','revoked')), CONSTRAINT "collaboration_visibility_grants_subject_id_valid" CHECK ("subject_id" > 0), CONSTRAINT "collaboration_visibility_grants_purpose_valid" CHECK (char_length("purpose") BETWEEN 3 AND 280), CONSTRAINT "collaboration_visibility_grants_not_self" CHECK ("owner_user_id" <> "grantee_user_id")
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "collaboration_visibility_grants_active_subject_unique_idx" ON "collaboration_visibility_grants" ("workspace_id", "owner_user_id", "grantee_user_id", "subject_type", "subject_id") WHERE "status" = 'active';
      CREATE INDEX IF NOT EXISTS "collaboration_visibility_grants_grantee_status_idx" ON "collaboration_visibility_grants" ("grantee_user_id", "status", "expires_at");
      CREATE INDEX IF NOT EXISTS "collaboration_visibility_grants_owner_created_idx" ON "collaboration_visibility_grants" ("owner_user_id", "created_at");
      CREATE TABLE IF NOT EXISTS "collaboration_audit_events" (
        "id" serial PRIMARY KEY NOT NULL, "workspace_id" uuid NOT NULL REFERENCES "collaboration_workspaces"("id") ON DELETE CASCADE, "actor_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL, "subject_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL, "action" text NOT NULL, "subject_type" text NOT NULL, "subject_id" text, "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "collaboration_audit_events_workspace_created_idx" ON "collaboration_audit_events" ("workspace_id", "created_at");
    `,
  },
  {
    id: "0137_ai_execution_and_signed_extensions",
    sql: `
      CREATE TABLE IF NOT EXISTS "ai_execution_preferences" (
        "user_id" integer PRIMARY KEY REFERENCES "users"("id") ON DELETE CASCADE, "execution_mode" text NOT NULL DEFAULT 'cloud', "preferred_provider" text NOT NULL DEFAULT 'anthropic', "cloud_fallback_enabled" boolean NOT NULL DEFAULT false, "revision" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "ai_execution_preferences_mode_valid" CHECK ("execution_mode" IN ('local','hybrid','cloud')), CONSTRAINT "ai_execution_preferences_provider_valid" CHECK ("preferred_provider" IN ('self_hosted','anthropic')), CONSTRAINT "ai_execution_preferences_revision_valid" CHECK ("revision" > 0), CONSTRAINT "ai_execution_preferences_fallback_valid" CHECK ("execution_mode" = 'hybrid' OR "cloud_fallback_enabled" = false)
      );
      ALTER TABLE "ai_orchestration_runs" ADD COLUMN IF NOT EXISTS "execution_mode" text NOT NULL DEFAULT 'cloud';
      ALTER TABLE "ai_orchestration_runs" ADD COLUMN IF NOT EXISTS "provider_preference" text NOT NULL DEFAULT 'anthropic';
      ALTER TABLE "ai_orchestration_runs" ADD COLUMN IF NOT EXISTS "cloud_fallback_enabled" boolean NOT NULL DEFAULT false;
      ALTER TABLE "ai_orchestration_runs" ADD COLUMN IF NOT EXISTS "provider_resolution" jsonb NOT NULL DEFAULT '{}'::jsonb;
      DO $$ BEGIN ALTER TABLE "ai_orchestration_runs" ADD CONSTRAINT "ai_orchestration_runs_execution_mode_valid" CHECK ("execution_mode" IN ('local','hybrid','cloud')); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN ALTER TABLE "ai_orchestration_runs" ADD CONSTRAINT "ai_orchestration_runs_provider_preference_valid" CHECK ("provider_preference" IN ('self_hosted','anthropic')); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN ALTER TABLE "ai_orchestration_runs" ADD CONSTRAINT "ai_orchestration_runs_fallback_valid" CHECK ("execution_mode" = 'hybrid' OR "cloud_fallback_enabled" = false); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      CREATE TABLE IF NOT EXISTS "extension_publishers" (
        "key_id" text PRIMARY KEY NOT NULL, "name" text NOT NULL, "public_key_pem" text NOT NULL, "status" text NOT NULL DEFAULT 'active', "created_at" timestamp NOT NULL DEFAULT now(), "revoked_at" timestamp,
        CONSTRAINT "extension_publishers_key_id_valid" CHECK ("key_id" ~ '^[a-z0-9][a-z0-9._-]{2,79}$'), CONSTRAINT "extension_publishers_name_valid" CHECK (char_length("name") BETWEEN 2 AND 100), CONSTRAINT "extension_publishers_status_valid" CHECK ("status" IN ('active','revoked'))
      );
      CREATE TABLE IF NOT EXISTS "extension_packages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "slug" text NOT NULL, "version" text NOT NULL, "display_name" text NOT NULL, "description" text NOT NULL, "manifest" jsonb NOT NULL, "manifest_digest" text NOT NULL, "publisher_key_id" text NOT NULL REFERENCES "extension_publishers"("key_id") ON DELETE RESTRICT, "signature" text NOT NULL, "status" text NOT NULL DEFAULT 'published', "created_at" timestamp NOT NULL DEFAULT now(), "revoked_at" timestamp,
        CONSTRAINT "extension_packages_slug_version_unique" UNIQUE ("slug", "version"), CONSTRAINT "extension_packages_slug_valid" CHECK ("slug" ~ '^[a-z0-9][a-z0-9-]{2,63}$'), CONSTRAINT "extension_packages_version_valid" CHECK ("version" ~ '^[0-9]+\\.[0-9]+\\.[0-9]+$'), CONSTRAINT "extension_packages_display_name_valid" CHECK (char_length("display_name") BETWEEN 2 AND 100), CONSTRAINT "extension_packages_description_valid" CHECK (char_length("description") BETWEEN 3 AND 500), CONSTRAINT "extension_packages_digest_valid" CHECK ("manifest_digest" ~ '^sha256:[0-9a-f]{64}$'), CONSTRAINT "extension_packages_status_valid" CHECK ("status" IN ('published','revoked'))
      );
      CREATE INDEX IF NOT EXISTS "extension_packages_status_slug_idx" ON "extension_packages" ("status", "slug", "created_at");
      CREATE TABLE IF NOT EXISTS "extension_installations" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "package_id" uuid NOT NULL REFERENCES "extension_packages"("id") ON DELETE RESTRICT, "extension_slug" text NOT NULL, "granted_permissions" jsonb NOT NULL DEFAULT '[]'::jsonb, "status" text NOT NULL DEFAULT 'enabled', "revision" integer NOT NULL DEFAULT 1, "installed_at" timestamp NOT NULL DEFAULT now(), "revoked_at" timestamp, "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "extension_installations_user_package_unique" UNIQUE ("user_id", "package_id"), CONSTRAINT "extension_installations_status_valid" CHECK ("status" IN ('enabled','revoked')), CONSTRAINT "extension_installations_revision_valid" CHECK ("revision" > 0)
      );
      CREATE INDEX IF NOT EXISTS "extension_installations_user_status_idx" ON "extension_installations" ("user_id", "status", "updated_at");
      CREATE UNIQUE INDEX IF NOT EXISTS "extension_installations_user_active_slug_unique_idx" ON "extension_installations" ("user_id", "extension_slug") WHERE "status" = 'enabled';
      CREATE TABLE IF NOT EXISTS "extension_audit_events" (
        "id" serial PRIMARY KEY NOT NULL, "user_id" integer REFERENCES "users"("id") ON DELETE CASCADE, "package_id" uuid REFERENCES "extension_packages"("id") ON DELETE SET NULL, "action" text NOT NULL, "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb, "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "extension_audit_events_user_created_idx" ON "extension_audit_events" ("user_id", "created_at");
    `,
  },
  {
    id: "0138_ai_memory_lifecycle",
    sql: `
      ALTER TABLE "ai_memory_policies" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      ALTER TABLE "ai_memory_policies" DROP CONSTRAINT IF EXISTS "ai_memory_policies_revision_valid";
      ALTER TABLE "ai_memory_policies" ADD CONSTRAINT "ai_memory_policies_revision_valid" CHECK ("revision" > 0);
    `,
  },
  {
    id: "0139_affirmation_reset_choice",
    sql: `
      ALTER TABLE "user_profile"
        ADD COLUMN IF NOT EXISTS "affirmation_auto_generation_enabled" boolean NOT NULL DEFAULT true;
    `,
  },
  {
    id: "0140_mission_page_quest_link",
    sql: `
      ALTER TABLE "mission_pages"
        ADD COLUMN IF NOT EXISTS "quest_id" integer REFERENCES "quests"("id") ON DELETE CASCADE;
      CREATE UNIQUE INDEX IF NOT EXISTS "mission_pages_quest_unique_idx"
        ON "mission_pages" ("quest_id") WHERE "quest_id" IS NOT NULL;
    `,
  },
  {
    id: "0141_registration_disclosure_provenance",
    sql: `
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "registration_disclosure_version" text,
        ADD COLUMN IF NOT EXISTS "registration_disclosure_acknowledged_at" timestamp;
      DO $$ BEGIN
        ALTER TABLE "users" ADD CONSTRAINT "users_registration_disclosure_version_valid"
          CHECK ("registration_disclosure_version" IS NULL OR "registration_disclosure_version" IN ('lyfeos.beta-access-and-privacy.v1', 'legacy_terms_boolean'));
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN
        ALTER TABLE "users" ADD CONSTRAINT "users_registration_disclosure_pair_valid"
          CHECK (("registration_disclosure_version" IS NULL) = ("registration_disclosure_acknowledged_at" IS NULL));
      EXCEPTION WHEN duplicate_object THEN NULL; END $$;
    `,
  },
  {
    id: "0142_canvas_templates",
    sql: `
      CREATE TABLE IF NOT EXISTS "canvas_templates" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "description" text,
        "category" text NOT NULL DEFAULT 'general',
        "document" jsonb NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "canvas_templates_name_valid" CHECK (char_length("name") BETWEEN 1 AND 80),
        CONSTRAINT "canvas_templates_description_valid" CHECK ("description" IS NULL OR char_length("description") <= 240),
        CONSTRAINT "canvas_templates_category_valid" CHECK (char_length("category") BETWEEN 1 AND 80 AND "category" ~ '^[A-Za-z0-9 _-]+$')
      );
      CREATE INDEX IF NOT EXISTS "canvas_templates_user_updated_idx" ON "canvas_templates" ("user_id", "updated_at" DESC);
    `,
  },
  {
    id: "0143_cross_product_consent_lifecycle",
    sql: `
      ALTER TABLE "cross_product_sharing_preferences" ADD COLUMN IF NOT EXISTS "revision" integer NOT NULL DEFAULT 1;
      ALTER TABLE "cross_product_sharing_preferences" ADD COLUMN IF NOT EXISTS "federation_subject_id" uuid NOT NULL DEFAULT gen_random_uuid();
      ALTER TABLE "cross_product_sharing_preferences" DROP CONSTRAINT IF EXISTS "cross_product_sharing_preferences_federation_subject_id_unique";
      ALTER TABLE "cross_product_sharing_preferences" ADD CONSTRAINT "cross_product_sharing_preferences_federation_subject_id_unique" UNIQUE ("federation_subject_id");
      ALTER TABLE "cross_product_sharing_preferences" DROP CONSTRAINT IF EXISTS "cross_product_sharing_preferences_revision_valid";
      ALTER TABLE "cross_product_sharing_preferences" ADD CONSTRAINT "cross_product_sharing_preferences_revision_valid" CHECK ("revision" > 0);
      CREATE TABLE IF NOT EXISTS "cross_product_sharing_revisions" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "revision" integer NOT NULL,
        "state" text NOT NULL,
        "allowed_destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "allowed_purposes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "affected_destinations" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "affected_purposes" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "policy_version" text NOT NULL,
        "event_id" text,
        "delivery_state" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "cross_product_sharing_revisions_user_revision_unique" UNIQUE ("user_id", "revision"),
        CONSTRAINT "cross_product_sharing_revisions_revision_valid" CHECK ("revision" > 0),
        CONSTRAINT "cross_product_sharing_revisions_state_valid" CHECK ("state" IN ('enabled', 'disabled')),
        CONSTRAINT "cross_product_sharing_revisions_delivery_valid" CHECK ("delivery_state" IN ('queued', 'not_configured')),
        CONSTRAINT "cross_product_sharing_revisions_policy_valid" CHECK ("policy_version" = 'lyfeos.cross-product-sharing.v1')
      );
      CREATE INDEX IF NOT EXISTS "cross_product_sharing_revisions_user_created_idx" ON "cross_product_sharing_revisions" ("user_id", "created_at" DESC, "id" DESC);
      INSERT INTO "cross_product_sharing_revisions" ("user_id", "revision", "state", "allowed_destinations", "allowed_purposes", "affected_destinations", "affected_purposes", "policy_version", "delivery_state", "created_at")
      SELECT "user_id", "revision", CASE WHEN "ecosystem_sharing_enabled" THEN 'enabled' ELSE 'disabled' END,
        CASE WHEN "ecosystem_sharing_enabled" THEN "allowed_destinations" ELSE '[]'::jsonb END,
        CASE WHEN "ecosystem_sharing_enabled" THEN "allowed_purposes" ELSE '[]'::jsonb END,
        "allowed_destinations", "allowed_purposes", 'lyfeos.cross-product-sharing.v1', 'not_configured', "updated_at"
      FROM "cross_product_sharing_preferences"
      ON CONFLICT ("user_id", "revision") DO NOTHING;
    `,
  },
  {
    id: "0144_integration_action_governance",
    sql: `
      CREATE TABLE IF NOT EXISTS "integration_action_receipts" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "integration_id" integer REFERENCES "integrations"("id") ON DELETE SET NULL,
        "service" text NOT NULL,
        "action_key" text NOT NULL,
        "capability" text NOT NULL,
        "risk" text NOT NULL,
        "request_fingerprint" varchar(64) NOT NULL,
        "title" text NOT NULL,
        "summary" text NOT NULL,
        "state" text DEFAULT 'pending' NOT NULL,
        "approval_policy" text NOT NULL,
        "decision" text,
        "expires_at" timestamp,
        "decided_at" timestamp,
        "consumed_at" timestamp,
        "completed_at" timestamp,
        "http_status" integer,
        "created_at" timestamp DEFAULT now() NOT NULL,
        CONSTRAINT "integration_action_receipts_state_check" CHECK ("state" IN ('pending','approved','denied','executing','succeeded','failed','expired')),
        CONSTRAINT "integration_action_receipts_decision_check" CHECK ("decision" IS NULL OR "decision" IN ('allow_once','always_allow','deny','not_required')),
        CONSTRAINT "integration_action_receipts_risk_check" CHECK ("risk" IN ('low','medium','important','high'))
      );
      CREATE INDEX IF NOT EXISTS "integration_action_receipts_user_created_idx" ON "integration_action_receipts" ("user_id", "created_at");
      CREATE INDEX IF NOT EXISTS "integration_action_receipts_pending_idx" ON "integration_action_receipts" ("user_id", "state", "expires_at");
    `,
  },
  {
    id: "0145_mission_external_links",
    sql: `
      CREATE TABLE IF NOT EXISTS "mission_external_links" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "quest_id" integer NOT NULL REFERENCES "quests"("id") ON DELETE CASCADE,
        "provider" text NOT NULL,
        "external_id" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "mission_external_links_quest_provider_unique" UNIQUE ("quest_id", "provider"),
        CONSTRAINT "mission_external_links_user_provider_external_unique" UNIQUE ("user_id", "provider", "external_id")
      );
      CREATE INDEX IF NOT EXISTS "mission_external_links_user_quest_idx" ON "mission_external_links" ("user_id", "quest_id");
      INSERT INTO "mission_external_links" ("user_id", "quest_id", "provider", "external_id")
      SELECT "user_id", "id", "external_source", "external_id"
      FROM "quests"
      WHERE "external_source" IS NOT NULL AND "external_id" IS NOT NULL
      ON CONFLICT DO NOTHING;
    `,
  },
  {
    id: "0146_grocery_intelligence",
    sql: `
      CREATE TABLE IF NOT EXISTS "grocery_pantry_items" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" text NOT NULL,
        "brand" text,
        "barcode" text,
        "quantity" real NOT NULL DEFAULT 1,
        "unit" text NOT NULL DEFAULT 'item',
        "reorder_at" real,
        "location" text,
        "expires_on" date,
        "purchased_on" date,
        "source" text NOT NULL DEFAULT 'manual',
        "catalog_provider_id" text,
        "catalog_external_id" text,
        "catalog_dataset_version" text,
        "catalog_attribution_text" text,
        "catalog_attribution_url" text,
        "status" text NOT NULL DEFAULT 'active',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "grocery_pantry_items_quantity_check" CHECK ("quantity" >= 0),
        CONSTRAINT "grocery_pantry_items_status_check" CHECK ("status" IN ('active', 'archived'))
      );
      CREATE INDEX IF NOT EXISTS "grocery_pantry_items_user_status_idx" ON "grocery_pantry_items" ("user_id", "status", "updated_at");
      CREATE INDEX IF NOT EXISTS "grocery_pantry_items_user_barcode_idx" ON "grocery_pantry_items" ("user_id", "barcode");

      CREATE TABLE IF NOT EXISTS "grocery_shopping_items" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "pantry_item_id" integer REFERENCES "grocery_pantry_items"("id") ON DELETE SET NULL,
        "name" text NOT NULL,
        "brand" text,
        "quantity" real NOT NULL DEFAULT 1,
        "unit" text NOT NULL DEFAULT 'item',
        "note" text,
        "status" text NOT NULL DEFAULT 'pending',
        "generated_by" text NOT NULL DEFAULT 'manual',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "grocery_shopping_items_quantity_check" CHECK ("quantity" > 0),
        CONSTRAINT "grocery_shopping_items_status_check" CHECK ("status" IN ('pending', 'completed', 'archived'))
      );
      CREATE INDEX IF NOT EXISTS "grocery_shopping_items_user_status_idx" ON "grocery_shopping_items" ("user_id", "status", "updated_at");
      CREATE INDEX IF NOT EXISTS "grocery_shopping_items_user_pantry_idx" ON "grocery_shopping_items" ("user_id", "pantry_item_id");
      CREATE UNIQUE INDEX IF NOT EXISTS "grocery_shopping_items_pending_pantry_unique_idx" ON "grocery_shopping_items" ("user_id", "pantry_item_id") WHERE "status" = 'pending' AND "pantry_item_id" IS NOT NULL;

      CREATE TABLE IF NOT EXISTS "grocery_receipt_drafts" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "source_text" text NOT NULL,
        "parsed_items" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "status" text NOT NULL DEFAULT 'draft',
        "applied_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "grocery_receipt_drafts_status_check" CHECK ("status" IN ('draft', 'applied', 'discarded'))
      );
      CREATE INDEX IF NOT EXISTS "grocery_receipt_drafts_user_created_idx" ON "grocery_receipt_drafts" ("user_id", "created_at");

      CREATE TABLE IF NOT EXISTS "brand_ownership_research_reports" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "brand" text NOT NULL,
        "barcode" text,
        "report_type" text NOT NULL,
        "note" text,
        "evidence_url" text,
        "status" text NOT NULL DEFAULT 'received',
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "brand_ownership_research_reports_type_check" CHECK ("report_type" IN ('missing_brand', 'correction', 'new_source')),
        CONSTRAINT "brand_ownership_research_reports_status_check" CHECK ("status" IN ('received', 'under_review', 'resolved', 'rejected'))
      );
      CREATE INDEX IF NOT EXISTS "brand_ownership_research_reports_user_created_idx" ON "brand_ownership_research_reports" ("user_id", "created_at");
    `,
  },
  {
    id: "0147_brand_ownership_review",
    sql: `
      ALTER TABLE "brand_ownership_research_reports"
        ADD COLUMN IF NOT EXISTS "reviewer_access_granted" boolean NOT NULL DEFAULT false;
      CREATE TABLE IF NOT EXISTS "ownership_review_grants" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "status" text NOT NULL DEFAULT 'active',
        "created_at" timestamp NOT NULL DEFAULT now(),
        "revoked_at" timestamp,
        CONSTRAINT "ownership_review_grants_status_check" CHECK ("status" IN ('active', 'revoked'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "ownership_review_grants_user_unique_idx" ON "ownership_review_grants" ("user_id");
      CREATE INDEX IF NOT EXISTS "ownership_review_grants_status_idx" ON "ownership_review_grants" ("status");
      CREATE TABLE IF NOT EXISTS "brand_ownership_registry_entries" (
        "id" serial PRIMARY KEY NOT NULL,
        "canonical_key" text NOT NULL,
        "profile" jsonb NOT NULL,
        "status" text NOT NULL DEFAULT 'active',
        "revision" integer NOT NULL DEFAULT 1,
        "source_report_id" integer REFERENCES "brand_ownership_research_reports"("id") ON DELETE SET NULL,
        "reviewed_by_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "review_note" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "brand_ownership_registry_entries_status_check" CHECK ("status" IN ('active', 'revoked'))
      );
      CREATE UNIQUE INDEX IF NOT EXISTS "brand_ownership_registry_entries_key_unique_idx" ON "brand_ownership_registry_entries" ("canonical_key");
      CREATE INDEX IF NOT EXISTS "brand_ownership_registry_entries_status_updated_idx" ON "brand_ownership_registry_entries" ("status", "updated_at");
      CREATE TABLE IF NOT EXISTS "brand_ownership_registry_lookup_keys" (
        "normalized_key" text PRIMARY KEY NOT NULL,
        "entry_id" integer NOT NULL REFERENCES "brand_ownership_registry_entries"("id") ON DELETE CASCADE,
        "created_at" timestamp NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "brand_ownership_registry_lookup_keys_entry_idx" ON "brand_ownership_registry_lookup_keys" ("entry_id");
      CREATE TABLE IF NOT EXISTS "brand_ownership_registry_revisions" (
        "id" serial PRIMARY KEY NOT NULL,
        "entry_id" integer NOT NULL REFERENCES "brand_ownership_registry_entries"("id") ON DELETE CASCADE,
        "revision" integer NOT NULL,
        "profile" jsonb NOT NULL,
        "status" text NOT NULL,
        "source_report_id" integer REFERENCES "brand_ownership_research_reports"("id") ON DELETE SET NULL,
        "reviewed_by_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
        "reason" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "brand_ownership_registry_revisions_status_check" CHECK ("status" IN ('active', 'revoked')),
        CONSTRAINT "brand_ownership_registry_revisions_entry_revision_unique" UNIQUE ("entry_id", "revision")
      );
    `,
  },
  {
    id: "0148_food_review_preferences",
    sql: `
      CREATE TABLE IF NOT EXISTS "food_review_preferences" (
        "user_id" integer PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "kosher_package_confirmation" boolean NOT NULL DEFAULT false,
        "updated_at" timestamp NOT NULL DEFAULT now()
      );
    `,
  },
  {
    id: "0149_food_package_confirmations",
    sql: `
      CREATE TABLE IF NOT EXISTS "food_package_confirmations" (
        "id" serial PRIMARY KEY NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE cascade,
        "product_key" text NOT NULL,
        "barcode" text NOT NULL,
        "product_name" text NOT NULL,
        "brand" text,
        "catalog_provider_id" text NOT NULL,
        "catalog_external_id" text NOT NULL,
        "catalog_dataset_version" text NOT NULL,
        "catalog_item_version" text NOT NULL,
        "catalog_territory" text NOT NULL,
        "kind" text NOT NULL,
        "mark_key" text NOT NULL,
        "mark_label" text NOT NULL,
        "confirmation_method" text NOT NULL,
        "confirmed_at" timestamp NOT NULL DEFAULT now(),
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "food_package_confirmations_user_product_mark_unique" UNIQUE ("user_id", "product_key", "kind", "mark_key")
      );
      CREATE INDEX IF NOT EXISTS "food_package_confirmations_user_barcode_confirmed_idx" ON "food_package_confirmations" ("user_id", "barcode", "confirmed_at");
    `,
  },
  {
      id: "0150_nutrition_food_catalog_evidence",
      sql: `
        ALTER TABLE "nutrition_foods"
          ADD COLUMN IF NOT EXISTS "catalog_evidence" jsonb;
      `,
    },
  {
      id: "0151_nutrition_diary_food_evidence",
      sql: `
        ALTER TABLE "nutrition_diary_entries"
          ADD COLUMN IF NOT EXISTS "food_evidence_snapshot" jsonb;
      `,
    },
  {
      id: "0152_web_push_fcm_token_nullable",
      sql: `
        ALTER TABLE "push_subscriptions" ALTER COLUMN "fcm_token" DROP NOT NULL;
      `,
    },
  {
      id: "0153_workout_set_structure",
      sql: `
        ALTER TABLE "workout_exercises"
          ADD COLUMN IF NOT EXISTS "superset_group" text;
        ALTER TABLE "workout_sets"
          ADD COLUMN IF NOT EXISTS "set_kind" text NOT NULL DEFAULT 'working',
          ADD COLUMN IF NOT EXISTS "reached_failure" boolean NOT NULL DEFAULT false;
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'workout_sets_set_kind_check'
          ) THEN
            ALTER TABLE "workout_sets"
              ADD CONSTRAINT "workout_sets_set_kind_check"
              CHECK ("set_kind" IN ('warmup', 'working', 'drop'));
          END IF;
        END $$;
      `,
    },
  {
      id: "0154_wellness_self_report_provenance",
      sql: `
        ALTER TABLE "user_daily_logs"
          ADD COLUMN IF NOT EXISTS "wellness_reported_at" timestamp;
      `,
    },
  {
      id: "0155_sleep_self_report_provenance",
      sql: `
        ALTER TABLE "user_daily_logs"
          ADD COLUMN IF NOT EXISTS "sleep_reported_at" timestamp;
      `,
    },
  {
      id: "0156_grocery_recall_monitoring",
      sql: `
        ALTER TABLE "grocery_pantry_items"
          ADD COLUMN IF NOT EXISTS "last_recall_checked_at" timestamp;
        CREATE INDEX IF NOT EXISTS "grocery_pantry_items_recall_monitor_idx"
          ON "grocery_pantry_items" ("status", "last_recall_checked_at");
        CREATE TABLE IF NOT EXISTS "grocery_recall_monitoring_preferences" (
          "id" serial PRIMARY KEY,
          "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "enabled" boolean NOT NULL DEFAULT false,
          "last_checked_at" timestamp,
          "updated_at" timestamp NOT NULL DEFAULT now()
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "grocery_recall_monitoring_preferences_user_unique_idx"
          ON "grocery_recall_monitoring_preferences" ("user_id");
        CREATE INDEX IF NOT EXISTS "grocery_recall_monitoring_preferences_enabled_checked_idx"
          ON "grocery_recall_monitoring_preferences" ("enabled", "last_checked_at");
        CREATE TABLE IF NOT EXISTS "grocery_recall_alerts" (
          "id" serial PRIMARY KEY,
          "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "pantry_item_id" integer NOT NULL REFERENCES "grocery_pantry_items"("id") ON DELETE CASCADE,
          "recall_number" text NOT NULL,
          "product_description" text NOT NULL,
          "classification" text,
          "reason_for_recall" text,
          "code_info" text,
          "source_url" text NOT NULL,
          "status" text NOT NULL DEFAULT 'open',
          "detected_at" timestamp NOT NULL DEFAULT now(),
          "last_seen_at" timestamp NOT NULL DEFAULT now(),
          "dismissed_at" timestamp
        );
        CREATE UNIQUE INDEX IF NOT EXISTS "grocery_recall_alerts_pantry_recall_unique_idx"
          ON "grocery_recall_alerts" ("pantry_item_id", "recall_number");
        CREATE INDEX IF NOT EXISTS "grocery_recall_alerts_user_status_idx"
          ON "grocery_recall_alerts" ("user_id", "status", "last_seen_at");
      `,
    },
  {
    id: "0157_nutrition_recipe_sources",
    sql: `
      ALTER TABLE "nutrition_recipes" ADD COLUMN IF NOT EXISTS "source_url" text;
      ALTER TABLE "nutrition_recipe_revisions" ADD COLUMN IF NOT EXISTS "source_url" text;
    `,
  },
  {
    id: "0158_ingredient_evidence_classifications",
    sql: `
      ALTER TABLE "ingredient_scan_items" DROP CONSTRAINT IF EXISTS "ingredient_scan_items_classification_valid";
      ALTER TABLE "ingredient_scan_items" ADD CONSTRAINT "ingredient_scan_items_classification_valid"
        CHECK ("classification" IN ('unknown', 'label_fact', 'preference_match', 'regulatory_notice', 'declared_major_allergen_label_term', 'declared_color_additive', 'declared_sulfiting_agent', 'declared_non_nutritive_sweetener', 'declared_caffeine_source', 'declared_partially_hydrogenated_oil'));
      ALTER TABLE "ingredient_scan_items" DROP CONSTRAINT IF EXISTS "ingredient_scan_items_evidence_strength_valid";
      ALTER TABLE "ingredient_scan_items" ADD CONSTRAINT "ingredient_scan_items_evidence_strength_valid"
        CHECK ("evidence_strength" IN ('unverified', 'source_supplied', 'curated', 'regulatory_identity'));
    `,
  },
  {
    id: "0159_food_compass",
    sql: `
      CREATE TABLE IF NOT EXISTS "food_compass_places" (
        "id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "name" text NOT NULL, "place_type" text NOT NULL, "address" text, "city" text, "region" text, "postal_code" text,
        "latitude" real, "longitude" real, "website_url" text, "source_name" text NOT NULL, "source_url" text,
        "source_updated_on" date, "verified_on" date, "notes" text, "status" text NOT NULL DEFAULT 'active',
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "food_compass_places_type_valid" CHECK ("place_type" IN ('farm', 'market', 'grocery', 'restaurant', 'producer', 'other')),
        CONSTRAINT "food_compass_places_status_valid" CHECK ("status" IN ('active', 'archived')),
        CONSTRAINT "food_compass_places_latitude_valid" CHECK ("latitude" IS NULL OR "latitude" BETWEEN -90 AND 90),
        CONSTRAINT "food_compass_places_longitude_valid" CHECK ("longitude" IS NULL OR "longitude" BETWEEN -180 AND 180)
      );
      CREATE INDEX IF NOT EXISTS "food_compass_places_user_status_updated_idx" ON "food_compass_places" ("user_id", "status", "updated_at");
      CREATE INDEX IF NOT EXISTS "food_compass_places_user_type_idx" ON "food_compass_places" ("user_id", "place_type");
      CREATE TABLE IF NOT EXISTS "food_compass_offers" (
        "id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "place_id" integer NOT NULL REFERENCES "food_compass_places"("id") ON DELETE CASCADE, "name" text NOT NULL,
        "category" text, "price" real, "currency" text NOT NULL DEFAULT 'USD', "availability_status" text NOT NULL DEFAULT 'unknown',
        "fulfillment_mode" text NOT NULL DEFAULT 'unknown', "external_action_url" text, "source_name" text NOT NULL, "source_url" text,
        "source_updated_on" date, "verified_on" date, "notes" text, "status" text NOT NULL DEFAULT 'active',
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "food_compass_offers_availability_valid" CHECK ("availability_status" IN ('available', 'limited', 'unavailable', 'unknown')),
        CONSTRAINT "food_compass_offers_fulfillment_valid" CHECK ("fulfillment_mode" IN ('pickup', 'delivery', 'shipping', 'in_store', 'unknown')),
        CONSTRAINT "food_compass_offers_status_valid" CHECK ("status" IN ('active', 'archived')),
        CONSTRAINT "food_compass_offers_price_valid" CHECK ("price" IS NULL OR "price" >= 0)
      );
      CREATE INDEX IF NOT EXISTS "food_compass_offers_user_status_updated_idx" ON "food_compass_offers" ("user_id", "status", "updated_at");
      CREATE INDEX IF NOT EXISTS "food_compass_offers_place_status_idx" ON "food_compass_offers" ("place_id", "status");
      CREATE INDEX IF NOT EXISTS "food_compass_offers_user_fulfillment_idx" ON "food_compass_offers" ("user_id", "fulfillment_mode");
      CREATE TABLE IF NOT EXISTS "food_compass_correction_reports" (
        "id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "place_id" integer REFERENCES "food_compass_places"("id") ON DELETE SET NULL,
        "offer_id" integer REFERENCES "food_compass_offers"("id") ON DELETE SET NULL, "report_type" text NOT NULL,
        "note" text, "evidence_url" text, "status" text NOT NULL DEFAULT 'open', "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "food_compass_correction_reports_type_valid" CHECK ("report_type" IN ('stale', 'correction', 'closed', 'missing')),
        CONSTRAINT "food_compass_correction_reports_status_valid" CHECK ("status" IN ('open', 'withdrawn'))
      );
      CREATE INDEX IF NOT EXISTS "food_compass_correction_reports_user_created_idx" ON "food_compass_correction_reports" ("user_id", "created_at");
    `,
  },
  {
    id: "0160_ingredient_scanner_parity",
    sql: `
      ALTER TABLE "ingredient_scans" ADD COLUMN IF NOT EXISTS "favorite" boolean NOT NULL DEFAULT false;
      CREATE INDEX IF NOT EXISTS "ingredient_scans_user_favorite_created_idx" ON "ingredient_scans" ("user_id", "favorite", "created_at");
      ALTER TABLE "ingredient_scan_items" DROP CONSTRAINT IF EXISTS "ingredient_scan_items_classification_valid";
      ALTER TABLE "ingredient_scan_items" ADD CONSTRAINT "ingredient_scan_items_classification_valid"
        CHECK ("classification" IN ('unknown', 'label_fact', 'preference_match', 'regulatory_notice', 'declared_major_allergen_label_term', 'declared_color_additive', 'declared_sulfiting_agent', 'declared_non_nutritive_sweetener', 'declared_caffeine_source', 'declared_partially_hydrogenated_oil', 'declared_seed_oil'));
    `,
  },
  {
    id: "0161_mission_evidence_corrections",
    sql: `
      ALTER TABLE "mission_evidence" ADD COLUMN IF NOT EXISTS "supersedes_evidence_id" integer REFERENCES "mission_evidence"("id") ON DELETE SET NULL;
      ALTER TABLE "mission_evidence" ADD COLUMN IF NOT EXISTS "correction_reason" text;
      CREATE INDEX IF NOT EXISTS "mission_evidence_supersedes_idx" ON "mission_evidence" ("supersedes_evidence_id");
    `,
  },
  {
    id: "0162_spirit_log",
    sql: `
      CREATE TABLE IF NOT EXISTS "spirit_entries" (
        "id" serial PRIMARY KEY,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "entry_date" date NOT NULL,
        "kind" text NOT NULL,
        "title" varchar(180) NOT NULL,
        "scripture" varchar(300),
        "content" text NOT NULL,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "spirit_entries_kind_valid" CHECK ("kind" IN ('bible_study', 'prayer', 'reflection', 'sermon', 'other'))
      );
      CREATE INDEX IF NOT EXISTS "spirit_entries_user_date_idx" ON "spirit_entries" ("user_id", "entry_date");
      CREATE INDEX IF NOT EXISTS "spirit_entries_user_kind_date_idx" ON "spirit_entries" ("user_id", "kind", "entry_date");
    `,
  },
  {
    id: "0163_data_vault_workspace_completion",
    sql: `
      CREATE TABLE IF NOT EXISTS "slides" ("id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "title" text NOT NULL, "description" text, "document" jsonb NOT NULL, "favorite" boolean NOT NULL DEFAULT false, "deleted_at" timestamp, "revision" integer NOT NULL DEFAULT 1, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now());
      CREATE INDEX IF NOT EXISTS "slides_user_updated_idx" ON "slides" ("user_id", "updated_at");
      CREATE INDEX IF NOT EXISTS "slides_user_deleted_idx" ON "slides" ("user_id", "deleted_at");
      CREATE TABLE IF NOT EXISTS "slide_revisions" ("id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "slide_id" integer NOT NULL REFERENCES "slides"("id") ON DELETE CASCADE, "revision_number" integer NOT NULL, "action" text NOT NULL, "snapshot" jsonb NOT NULL, "created_at" timestamp NOT NULL DEFAULT now(), CONSTRAINT "slide_revisions_slide_revision_idx" UNIQUE ("slide_id", "revision_number"));
      CREATE INDEX IF NOT EXISTS "slide_revisions_user_slide_created_idx" ON "slide_revisions" ("user_id", "slide_id", "created_at");
      CREATE TABLE IF NOT EXISTS "vault_forms" ("id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "title" text NOT NULL, "description" text, "definition" jsonb NOT NULL, "confirmation_text" text NOT NULL DEFAULT 'Response saved.', "backing_database_id" integer REFERENCES "workspace_databases"("id") ON DELETE SET NULL, "favorite" boolean NOT NULL DEFAULT false, "active" boolean NOT NULL DEFAULT true, "deleted_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now());
      CREATE INDEX IF NOT EXISTS "vault_forms_user_updated_idx" ON "vault_forms" ("user_id", "updated_at");
      CREATE INDEX IF NOT EXISTS "vault_forms_user_deleted_idx" ON "vault_forms" ("user_id", "deleted_at");
      CREATE TABLE IF NOT EXISTS "vault_form_responses" ("id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "form_id" integer NOT NULL REFERENCES "vault_forms"("id") ON DELETE CASCADE, "values" jsonb NOT NULL, "created_at" timestamp NOT NULL DEFAULT now());
      CREATE INDEX IF NOT EXISTS "vault_form_responses_user_form_created_idx" ON "vault_form_responses" ("user_id", "form_id", "created_at");
      CREATE TABLE IF NOT EXISTS "vault_item_states" ("id" serial PRIMARY KEY, "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE, "item_type" text NOT NULL, "item_id" integer NOT NULL, "favorite" boolean NOT NULL DEFAULT false, "trashed_at" timestamp, "last_opened_at" timestamp, "updated_at" timestamp NOT NULL DEFAULT now(), CONSTRAINT "vault_item_states_user_type_item_idx" UNIQUE ("user_id", "item_type", "item_id"));
      CREATE INDEX IF NOT EXISTS "vault_item_states_user_trash_recent_idx" ON "vault_item_states" ("user_id", "trashed_at", "last_opened_at");
    `,
  },
  {
    id: "0164_private_imessage_bridge",
    sql: `
      CREATE TABLE IF NOT EXISTS "message_bridge_devices" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "display_name" text NOT NULL, "platform" text NOT NULL DEFAULT 'macos', "status" text NOT NULL DEFAULT 'pairing',
        "pairing_token_hash" text, "pairing_expires_at" timestamp, "access_token_hash" text, "public_key" text,
        "permissions" jsonb NOT NULL DEFAULT '{"read":false,"send":false}'::jsonb,
        "last_seen_at" timestamp, "paired_at" timestamp, "revoked_at" timestamp,
        "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_bridge_devices_status_check" CHECK ("status" IN ('pairing','active','revoked','error'))
      );
      CREATE INDEX IF NOT EXISTS "message_bridge_devices_user_status_idx" ON "message_bridge_devices" ("user_id", "status");
      CREATE UNIQUE INDEX IF NOT EXISTS "message_bridge_devices_access_token_unique" ON "message_bridge_devices" ("access_token_hash") WHERE "access_token_hash" IS NOT NULL;
      CREATE TABLE IF NOT EXISTS "message_bridge_threads" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "device_id" uuid NOT NULL REFERENCES "message_bridge_devices"("id") ON DELETE CASCADE,
        "external_thread_id" text NOT NULL, "conversation_id" uuid NOT NULL REFERENCES "message_conversations"("id") ON DELETE CASCADE,
        "title" text NOT NULL, "recipient_handle" text, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_bridge_threads_device_external_unique" UNIQUE ("device_id", "external_thread_id"),
        CONSTRAINT "message_bridge_threads_conversation_unique" UNIQUE ("conversation_id")
      );
      CREATE TABLE IF NOT EXISTS "message_bridge_imported_messages" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "device_id" uuid NOT NULL REFERENCES "message_bridge_devices"("id") ON DELETE CASCADE,
        "provider_message_id" text NOT NULL, "message_id" uuid NOT NULL REFERENCES "conversation_messages"("id") ON DELETE CASCADE,
        "created_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_bridge_imported_messages_device_provider_unique" UNIQUE ("device_id", "provider_message_id")
      );
      CREATE TABLE IF NOT EXISTS "message_bridge_commands" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "device_id" uuid NOT NULL REFERENCES "message_bridge_devices"("id") ON DELETE CASCADE,
        "conversation_id" uuid NOT NULL REFERENCES "message_conversations"("id") ON DELETE CASCADE,
        "message_id" uuid NOT NULL REFERENCES "conversation_messages"("id") ON DELETE CASCADE,
        "kind" text NOT NULL DEFAULT 'send', "payload" jsonb NOT NULL DEFAULT '{}'::jsonb, "state" text NOT NULL DEFAULT 'pending',
        "failure_code" text, "completed_at" timestamp, "created_at" timestamp NOT NULL DEFAULT now(), "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "message_bridge_commands_message_unique" UNIQUE ("message_id"),
        CONSTRAINT "message_bridge_commands_kind_check" CHECK ("kind" = 'send'),
        CONSTRAINT "message_bridge_commands_state_check" CHECK ("state" IN ('pending','sent','delivered','failed'))
      );
      CREATE INDEX IF NOT EXISTS "message_bridge_commands_device_state_idx" ON "message_bridge_commands" ("device_id", "state", "created_at");
    `,
  },
  {
    id: "0165_multi_device_message_bridge_threads",
    sql: `
      ALTER TABLE "message_bridge_threads" DROP CONSTRAINT IF EXISTS "message_bridge_threads_conversation_unique";
      DROP INDEX IF EXISTS "message_bridge_threads_conversation_unique";
      CREATE UNIQUE INDEX IF NOT EXISTS "message_bridge_threads_device_conversation_unique" ON "message_bridge_threads" ("device_id", "conversation_id");
    `,
  },
  {
    id: "0166_adult_eligibility_acknowledgment",
    sql: `
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "adult_eligibility_acknowledged_at" timestamp;
    `,
  },
  {
    id: "0167_spirit_log_cross_version_writes",
    sql: `
      -- Both Spirit Log versions can write to a database that has been upgraded.
      DO $spirit_compat$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'spirit_entries' AND column_name = 'occurred_at'
        ) OR NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'spirit_entries' AND column_name = 'entry_date'
        ) THEN
          RETURN;
        END IF;

        CREATE OR REPLACE FUNCTION public.sync_spirit_entry_versions()
        RETURNS trigger LANGUAGE plpgsql AS $sync$
        BEGIN
          IF TG_OP = 'INSERT' THEN
            IF NEW.occurred_at IS NULL THEN
              NEW.occurred_at := NEW.entry_date::timestamp;
              NEW.entry_type := CASE WHEN NEW.kind IN ('bible_study', 'prayer') THEN NEW.kind ELSE 'reflection' END;
              NEW.source_reference := NEW.scripture;
            ELSE
              NEW.entry_date := NEW.occurred_at::date;
              NEW.kind := NEW.entry_type;
              NEW.scripture := left(NEW.source_reference, 300);
            END IF;
            RETURN NEW;
          END IF;

          IF NEW.entry_date IS DISTINCT FROM OLD.entry_date THEN
            NEW.occurred_at := NEW.entry_date + OLD.occurred_at::time;
          ELSIF NEW.occurred_at IS DISTINCT FROM OLD.occurred_at THEN
            NEW.entry_date := NEW.occurred_at::date;
          END IF;

          IF NEW.kind IS DISTINCT FROM OLD.kind THEN
            NEW.entry_type := CASE WHEN NEW.kind IN ('bible_study', 'prayer') THEN NEW.kind ELSE 'reflection' END;
          ELSIF NEW.entry_type IS DISTINCT FROM OLD.entry_type THEN
            NEW.kind := NEW.entry_type;
          END IF;

          IF NEW.scripture IS DISTINCT FROM OLD.scripture THEN
            NEW.source_reference := NEW.scripture;
          ELSIF NEW.source_reference IS DISTINCT FROM OLD.source_reference THEN
            NEW.scripture := left(NEW.source_reference, 300);
          END IF;
          RETURN NEW;
        END
        $sync$;

        -- Rows made by the newer app may be missing fields the original UI expects.
        UPDATE public.spirit_entries
        SET entry_date = coalesce(entry_date, occurred_at::date),
            kind = coalesce(kind, entry_type),
            scripture = CASE WHEN entry_date IS NULL AND kind IS NULL THEN left(source_reference, 300) ELSE scripture END
        WHERE entry_date IS NULL OR kind IS NULL;

        DROP TRIGGER IF EXISTS sync_spirit_entry_versions ON public.spirit_entries;
        CREATE TRIGGER sync_spirit_entry_versions
          BEFORE INSERT OR UPDATE ON public.spirit_entries
          FOR EACH ROW EXECUTE FUNCTION public.sync_spirit_entry_versions();
      END
      $spirit_compat$;
    `,
  },
  {
    id: "0168_waitlist_contact_details",
    sql: `
      ALTER TABLE "waitlist_emails"
        ADD COLUMN IF NOT EXISTS "name" text,
        ADD COLUMN IF NOT EXISTS "phone" text;
    `,
  },
];

async function run(): Promise<void> {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL must be set for release migrations");
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`CREATE TABLE IF NOT EXISTS "lyfeos_schema_migrations" ("id" text PRIMARY KEY, "applied_at" timestamp NOT NULL DEFAULT now())`);
    for (const migration of migrations) {
      const applied = await client.query<{ id: string }>(`SELECT "id" FROM "lyfeos_schema_migrations" WHERE "id" = $1`, [migration.id]);
      if (applied.rowCount) continue;
      await client.query(migration.sql);
      await client.query(`INSERT INTO "lyfeos_schema_migrations" ("id") VALUES ($1)`, [migration.id]);
      console.log(`Applied ${migration.id}`);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((error) => {
  console.error("Release migration failed", error);
  process.exitCode = 1;
});
