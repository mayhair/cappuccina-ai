-- Per-user image generation/editing model preference ('flare' or 'sunburst').
ALTER TABLE users ADD COLUMN image_model TEXT NOT NULL DEFAULT 'flare';
