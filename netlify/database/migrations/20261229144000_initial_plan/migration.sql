INSERT INTO "Plan" ("id", "name", "setupCents", "monthlyCents")
VALUES ('cz-professional-v1', 'Plano Profissional', 400000, 400000)
ON CONFLICT ("name") DO NOTHING;
