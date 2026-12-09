-- Twin actor generation is priced on its own app row so the twin flow can
-- charge 1 credit without touching the AI Image price (image_generator).
-- Additive only: no existing row is modified or deleted.
INSERT INTO "AiApp" ("id", "slug", "name", "description", "appType", "parameterSchema", "createdAt", "updatedAt")
VALUES (
  'aiapp_twin_generator',
  'twin_generator',
  'Twin actor generator',
  'Generates a presenter headshot asset from an uploaded portrait.',
  'image',
  '{}'::jsonb,
  now(),
  now()
)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "SiteAiApp" ("id", "siteId", "aiAppId", "enabled", "creditCost", "routeKey", "createdAt", "updatedAt")
SELECT 'siteaiapp_twin_' || s."id", s."id", 'aiapp_twin_generator', true, 1, 'twin_generator', now(), now()
FROM "Site" s
WHERE s."id" = 'site_aidreamcapes'
ON CONFLICT ("siteId", "aiAppId") DO NOTHING;
