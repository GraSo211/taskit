-- Quick tasks without a day, and the up-to-three tasks chosen for a day.
ALTER TABLE "Task" ADD COLUMN "undated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Task" ADD COLUMN "focusDate" DATE;
