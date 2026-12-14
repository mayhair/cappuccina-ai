-- Public unlisted chat share snapshots.
-- One active share per chat (chat_id UNIQUE). Deleting the chat or account
-- cascades here; revoking removes the row so re-sharing generates a new id.

CREATE TABLE shared_chats (
    id TEXT PRIMARY KEY,
    chat_id TEXT NOT NULL UNIQUE REFERENCES chats(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'chat',
    is_adult BOOLEAN NOT NULL DEFAULT false,
    has_webpage BOOLEAN NOT NULL DEFAULT false,
    has_uploads BOOLEAN NOT NULL DEFAULT false,
    message_count INTEGER NOT NULL DEFAULT 0,
    source_leaf_uid TEXT,
    source_updated_at TIMESTAMPTZ NOT NULL,
    snapshot JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_shared_chats_user ON shared_chats(user_id, updated_at DESC);
